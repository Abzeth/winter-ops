// The research log: every Live check verdict, kept beside the saved trip in DynamoDB,
// and later completed with what the trains really did.
import type { ConnectionVerdict } from "./connection";
import { dynamo } from "./aws.server";
import {
  actualOutcome,
  dueForOutcome,
  evaluationStats,
  type CheckLog,
  type EvaluationStats,
} from "./evaluation";
import { runAtStation, type LiveConnectionResult, type RunAtStation } from "./railcore.server";

const TABLE = "raahi-trips";
const PREFIX = "CHECK#";
// RailCore counts every lookup, so one pass completes only a few checks.
const FILL_PER_PASS = 5;
const MAX_ATTEMPTS = 6;
const SHOWN = 50;

type Attr = { S: string } | { N: string };
type Item = Record<string, Attr | undefined>;

const pk = (userId: string) => ({ S: `USER#${userId}` });
const str = (a: Attr | undefined) => (a && "S" in a && a.S ? a.S : undefined);
const num = (a: Attr | undefined) => (a && "N" in a ? Number(a.N) : undefined);
const VERDICTS = ["safe", "at_risk", "broken", "cancelled"];
const verdict = (a: Attr | undefined) => {
  const value = str(a);
  return value && VERDICTS.includes(value) ? (value as ConnectionVerdict) : undefined;
};

export async function logLiveCheck(
  userId: string,
  input: { arrivingTrain: string; departingTrain: string; station: string; changeMinutes: number },
  result: LiveConnectionResult,
): Promise<void> {
  if (!result.ok || !result.verdict) return;
  const checkedAt = new Date().toISOString();
  const item: Item = {
    pk: pk(userId),
    sk: { S: `${PREFIX}${checkedAt}#${crypto.randomUUID().slice(0, 8)}` },
    checkedAt: { S: checkedAt },
    arrivingTrain: { S: input.arrivingTrain.toUpperCase() },
    departingTrain: { S: input.departingTrain.toUpperCase() },
    station: { S: input.station },
    changeMinutes: { N: String(input.changeMinutes) },
    predicted: { S: result.verdict },
    outcome: { S: "pending" },
    attempts: { N: "0" },
  };
  const optional = (name: string, value: string | undefined) => {
    if (value) item[name] = { S: value };
  };
  optional("stationName", result.station);
  optional("arrivingRunDate", result.arriving?.runDate);
  optional("departingRunDate", result.departing?.runDate);
  optional("expectedArrival", result.expectedArrival);
  optional("expectedDeparture", result.expectedDeparture);
  if (typeof result.gapMinutes === "number") item["predictedGap"] = { N: String(result.gapMinutes) };
  await dynamo("PutItem", { TableName: TABLE, Item: item });
}

function toLog(item: Item): CheckLog | null {
  const id = str(item["sk"]);
  const checkedAt = str(item["checkedAt"]);
  const arrivingTrain = str(item["arrivingTrain"]);
  const departingTrain = str(item["departingTrain"]);
  const station = str(item["station"]);
  const predicted = verdict(item["predicted"]);
  const outcome = str(item["outcome"]);
  if (!id || !checkedAt || !arrivingTrain || !departingTrain || !station || !predicted) return null;
  const log: CheckLog = {
    id,
    checkedAt,
    arrivingTrain,
    departingTrain,
    station,
    changeMinutes: num(item["changeMinutes"]) ?? 20,
    predicted,
    predictedGap: num(item["predictedGap"]) ?? null,
    outcome: outcome === "known" || outcome === "unknown" ? outcome : "pending",
    attempts: num(item["attempts"]) ?? 0,
  };
  const copy = (
    key:
      | "stationName"
      | "arrivingRunDate"
      | "departingRunDate"
      | "expectedArrival"
      | "expectedDeparture"
      | "actualArrival"
      | "actualDeparture"
      | "lastTriedAt",
  ) => {
    const value = str(item[key]);
    if (value) log[key] = value;
  };
  copy("stationName");
  copy("arrivingRunDate");
  copy("departingRunDate");
  copy("expectedArrival");
  copy("expectedDeparture");
  copy("actualArrival");
  copy("actualDeparture");
  copy("lastTriedAt");
  const actual = verdict(item["actualVerdict"]);
  if (actual) {
    log.actual = actual;
    log.actualGap = num(item["actualGap"]) ?? null;
  }
  return log;
}

// Newest first.
async function listChecks(userId: string): Promise<CheckLog[]> {
  const logs: CheckLog[] = [];
  let start: Record<string, Attr> | undefined;
  for (let page = 0; page < 10; page += 1) {
    const response = await dynamo<{ Items?: Item[]; LastEvaluatedKey?: Record<string, Attr> }>(
      "Query",
      {
        TableName: TABLE,
        KeyConditionExpression: "pk = :pk AND begins_with(sk, :prefix)",
        ExpressionAttributeValues: { ":pk": pk(userId), ":prefix": { S: PREFIX } },
        ScanIndexForward: false,
        ...(start ? { ExclusiveStartKey: start } : {}),
      },
    );
    for (const item of response.Items ?? []) {
      const log = toLog(item);
      if (log) logs.push(log);
    }
    start = response.LastEvaluatedKey;
    if (!start) break;
  }
  return logs;
}

export interface Evaluation {
  stats: EvaluationStats;
  // The newest checks only; the percentages cover all of them.
  checks: CheckLog[];
  // Checks whose trains should have passed and can be completed now.
  due: number;
}

function summarise(logs: CheckLog[]): Evaluation {
  const now = Date.now();
  return {
    stats: evaluationStats(logs),
    checks: logs.slice(0, SHOWN),
    due: logs.filter((l) => dueForOutcome(l, now)).length,
  };
}

export async function evaluation(userId: string): Promise<Evaluation> {
  return summarise(await listChecks(userId));
}

async function saveOutcome(userId: string, log: CheckLog): Promise<void> {
  const names: Record<string, string> = { "#o": "outcome", "#n": "attempts", "#t": "lastTriedAt" };
  const values: Record<string, Attr> = {
    ":o": { S: log.outcome },
    ":n": { N: String(log.attempts) },
    ":t": { S: log.lastTriedAt ?? new Date().toISOString() },
  };
  let set = "#o = :o, #n = :n, #t = :t";
  const add = (name: string, value: Attr | undefined) => {
    if (!value) return;
    names[`#${name}`] = name;
    values[`:${name}`] = value;
    set += `, #${name} = :${name}`;
  };
  add("actualVerdict", log.actual ? { S: log.actual } : undefined);
  add("actualGap", typeof log.actualGap === "number" ? { N: String(log.actualGap) } : undefined);
  add("actualArrival", log.actualArrival ? { S: log.actualArrival } : undefined);
  add("actualDeparture", log.actualDeparture ? { S: log.actualDeparture } : undefined);
  await dynamo("UpdateItem", {
    TableName: TABLE,
    Key: { pk: pk(userId), sk: { S: log.id } },
    UpdateExpression: `SET ${set}`,
    ConditionExpression: "attribute_exists(pk)",
    ExpressionAttributeNames: names,
    ExpressionAttributeValues: values,
  });
}

// Asks RailCore what the trains of the oldest due checks really did, and writes it into the log.
export async function fillOutcomes(userId: string): Promise<Evaluation> {
  const logs = await listChecks(userId);
  const now = Date.now();
  const due = logs.filter((l) => dueForOutcome(l, now)).reverse().slice(0, FILL_PER_PASS);
  // Repeated checks of the same train run share one lookup.
  const runs = new Map<string, Promise<RunAtStation | null>>();
  const run = (train: string, date: string, station: string) => {
    const key = `${train}|${date}|${station.toLowerCase()}`;
    const known = runs.get(key) ?? runAtStation(train, date, station);
    runs.set(key, known);
    return known;
  };
  for (const log of due) {
    log.lastTriedAt = new Date(now).toISOString();
    if (!log.arrivingRunDate || !log.departingRunDate) {
      log.outcome = "unknown";
    } else {
      const [arriving, departing] = await Promise.all([
        run(log.arrivingTrain, log.arrivingRunDate, log.station),
        run(log.departingTrain, log.departingRunDate, log.station),
      ]);
      // The live service is busy or at its limit: leave the rest for the next pass.
      if (!arriving || !departing) break;
      log.attempts += 1;
      if (!arriving.found || !departing.found) {
        log.outcome = "unknown";
      } else {
        const actual = actualOutcome({
          changeMinutes: log.changeMinutes,
          cancelled: arriving.cancelled || departing.cancelled,
          arrivedAt: arriving.arrivedAt,
          departedAt: departing.departedAt,
        });
        if (actual) {
          log.outcome = "known";
          log.actual = actual.verdict;
          log.actualGap = actual.gapMinutes;
          if (arriving.arrivedAt) log.actualArrival = arriving.arrivedAt;
          if (departing.departedAt) log.actualDeparture = departing.departedAt;
        } else if (log.attempts >= MAX_ATTEMPTS) {
          log.outcome = "unknown";
        }
      }
    }
    try {
      await saveOutcome(userId, log);
    } catch (error) {
      console.error("check outcome could not be saved", error);
    }
  }
  return summarise(logs);
}
