// How Live check verdicts are scored against what the trains really did. Pure, so it is tested with the app.
import { checkConnection, type ConnectionVerdict } from "./connection";

export interface CheckLog {
  id: string;
  // When the check was made, ISO UTC.
  checkedAt: string;
  arrivingTrain: string;
  departingTrain: string;
  station: string;
  stationName?: string;
  arrivingRunDate?: string;
  departingRunDate?: string;
  changeMinutes: number;
  predicted: ConnectionVerdict;
  predictedGap: number | null;
  // "YYYY-MM-DD HH:mm", Indian time, as RailCore expected them when the check was made.
  expectedArrival?: string;
  expectedDeparture?: string;
  // pending: the trains have not both passed the station yet. unknown: RailCore never reported real times.
  outcome: "pending" | "known" | "unknown";
  actual?: ConnectionVerdict;
  actualGap?: number | null;
  actualArrival?: string;
  actualDeparture?: string;
  attempts: number;
  lastTriedAt?: string;
}

export const VERDICT_LABELS: Record<ConnectionVerdict, string> = {
  safe: "Safe",
  at_risk: "At Risk",
  broken: "Broken",
  cancelled: "Cancelled",
};

// The same connection rule, applied to the reported real times. null: it has not happened yet.
export function actualOutcome(input: {
  changeMinutes: number;
  cancelled: boolean;
  arrivedAt?: string | undefined;
  departedAt?: string | undefined;
}): { verdict: ConnectionVerdict; gapMinutes: number | null } | null {
  if (input.cancelled) return { verdict: "cancelled", gapMinutes: null };
  if (!input.arrivedAt || !input.departedAt) return null;
  const check = checkConnection({
    arrivesAt: input.arrivedAt,
    departsAt: input.departedAt,
    changeMinutes: input.changeMinutes,
  });
  return { verdict: check.verdict, gapMinutes: check.gapMinutes };
}

const istMs = (minute: string | undefined) =>
  minute ? Date.parse(`${minute.replace(" ", "T")}:00+05:30`) : Number.NaN;

const WAIT_AFTER_TRAINS_MS = 30 * 60_000;
const WAIT_WITHOUT_TIMES_MS = 6 * 3_600_000;
const RETRY_AFTER_MS = 3_600_000;

// Whether it is time to ask RailCore what really happened: both trains should have passed, and no try in the last hour.
export function dueForOutcome(log: CheckLog, nowMs: number): boolean {
  if (log.outcome !== "pending") return false;
  if (log.lastTriedAt && nowMs - Date.parse(log.lastTriedAt) < RETRY_AFTER_MS) return false;
  const times = [istMs(log.expectedArrival), istMs(log.expectedDeparture)].filter(
    (t) => !Number.isNaN(t),
  );
  const ready =
    times.length > 0
      ? Math.max(...times) + WAIT_AFTER_TRAINS_MS
      : Date.parse(log.checkedAt) + WAIT_WITHOUT_TIMES_MS;
  return nowMs >= ready;
}

export interface EvaluationStats {
  total: number;
  known: number;
  pending: number;
  unknown: number;
  // Percentages with one decimal; null while there is nothing to divide by.
  accuracy: number | null;
  missedCaught: number | null;
  falseAlarmRate: number | null;
  correct: number;
  // Checks whose real gap was shorter than the change time, or where a train was cancelled.
  missed: number;
  caught: number;
  // Checks where the change really was safe.
  made: number;
  falseAlarms: number;
  // counts[predicted][actual]
  counts: Record<ConnectionVerdict, Record<ConnectionVerdict, number>>;
}

const VERDICTS: ConnectionVerdict[] = ["safe", "at_risk", "broken", "cancelled"];
const percent = (part: number, whole: number) =>
  whole === 0 ? null : Math.round((part / whole) * 1000) / 10;

export function evaluationStats(logs: CheckLog[]): EvaluationStats {
  const row = (): Record<ConnectionVerdict, number> => ({
    safe: 0,
    at_risk: 0,
    broken: 0,
    cancelled: 0,
  });
  const counts = { safe: row(), at_risk: row(), broken: row(), cancelled: row() };
  let known = 0;
  let correct = 0;
  let missed = 0;
  let caught = 0;
  let made = 0;
  let falseAlarms = 0;
  for (const log of logs) {
    if (log.outcome !== "known" || !log.actual) continue;
    known += 1;
    counts[log.predicted][log.actual] += 1;
    if (log.predicted === log.actual) correct += 1;
    const warned = log.predicted !== "safe";
    if (log.actual === "safe") {
      made += 1;
      if (warned) falseAlarms += 1;
    } else {
      missed += 1;
      if (warned) caught += 1;
    }
  }
  return {
    total: logs.length,
    known,
    pending: logs.filter((l) => l.outcome === "pending").length,
    unknown: logs.filter((l) => l.outcome === "unknown").length,
    accuracy: percent(correct, known),
    missedCaught: percent(caught, missed),
    falseAlarmRate: percent(falseAlarms, made),
    correct,
    missed,
    caught,
    made,
    falseAlarms,
    counts,
  };
}

export { VERDICTS };
