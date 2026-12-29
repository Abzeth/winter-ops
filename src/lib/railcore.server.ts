// Live Indian Railways data from RailCore, reached through the connector gateway.
// Each successful lookup counts against the RailCore plan, so answers are trimmed and lookups are few.

import { checkConnection } from "./connection";

const GATEWAY_URL = "https://connector-gateway.lovable.dev/udc_railcore";

type Params = Record<string, string | number | undefined>;

class RailcoreError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
  ) {
    super(`RailCore request failed [${status}]: ${code}`);
  }
}

async function railcore<T>(path: string, params: Params = {}): Promise<T> {
  const lovableKey = process.env["LOVABLE_API_KEY"];
  const connectionKey = process.env["UDC_RAILCORE_API_KEY"];
  if (!lovableKey || !connectionKey) throw new RailcoreError(500, "NOT_CONNECTED");

  const url = new URL(`${GATEWAY_URL}${path}`);
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== "") url.searchParams.set(key, String(value));
  }
  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${lovableKey}`, "X-Connection-Api-Key": connectionKey },
  });
  if (!response.ok) {
    const body = await response.text();
    console.error(`RailCore request failed [${response.status}] ${path}: ${body.slice(0, 500)}`);
    let code = "UNKNOWN";
    try {
      code = (JSON.parse(body) as { error?: { code?: string } }).error?.code ?? code;
    } catch {
      // Not JSON; the status says enough.
    }
    throw new RailcoreError(response.status, code);
  }
  const json = (await response.json()) as { success: boolean; data: T; error?: { code?: string } };
  if (!json.success) throw new RailcoreError(response.status, json.error?.code ?? "UNKNOWN");
  return json.data;
}

interface LiveStation {
  station_code: string;
  station_name: string;
  scheduled_arrival?: string;
  scheduled_departure?: string;
  eta?: string;
  etd?: string;
  delay_arrival_minutes?: number;
  delay_departure_minutes?: number;
  platform_number?: string;
  actual_arrival?: string;
  actual_departure?: string;
  has_arrived?: boolean;
  has_departed?: boolean;
  is_stopping?: boolean;
}

interface LiveTrain {
  train_number: string;
  train_name?: string;
  journey_date?: string;
  status?: string;
  status_text?: string;
  cancellation?: { status?: string; fully_cancelled?: boolean; message?: string };
  current_station_name?: string;
  delay_minutes?: number;
  last_reported_at?: string;
  eta_destination_at?: string;
  stations?: LiveStation[];
}

// "2026-12-20T00:55:09.142+05:30" -> "2026-12-20 00:55" (already Indian time).
function minute(iso: string | undefined): string | undefined {
  return iso ? iso.slice(0, 16).replace("T", " ") : undefined;
}

function stopSummary(station: LiveStation) {
  return {
    code: station.station_code,
    name: station.station_name,
    booked_arrival: minute(station.scheduled_arrival),
    booked_departure: minute(station.scheduled_departure),
    expected_arrival: minute(station.eta),
    expected_departure: minute(station.etd),
    late_by_minutes: station.delay_arrival_minutes ?? station.delay_departure_minutes,
    platform: station.platform_number,
    reached: station.has_arrived ?? false,
    left: station.has_departed ?? false,
  };
}

function findStop(train: LiveTrain, station: string): LiveStation | undefined {
  const wanted = station.trim().toLowerCase();
  const stops = (train.stations ?? []).filter((s) => s.is_stopping !== false);
  return (
    stops.find((s) => s.station_code.toLowerCase() === wanted) ??
    stops.find((s) => s.station_name.toLowerCase().includes(wanted))
  );
}

function isCancelled(train: LiveTrain): boolean {
  return train.status === "CANCELLED" || train.cancellation?.fully_cancelled === true;
}

function liveTrain(trainNumber: string, date?: string): Promise<LiveTrain> {
  return railcore<LiveTrain>(
    `/trains/${encodeURIComponent(trainNumber.trim().toUpperCase())}/live`,
    { date },
  );
}

function dayAfter(date: string): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
}

function trainHeader(train: LiveTrain) {
  return {
    train_number: train.train_number,
    train_name: train.train_name,
    run_date: train.journey_date,
    status: train.status,
    status_text: train.status_text,
    cancellation:
      train.cancellation?.status === "NOT_CANCELLED" ? undefined : train.cancellation?.message,
    at_or_last_passed: train.current_station_name,
    late_by_minutes: train.delay_minutes,
    last_reported: minute(train.last_reported_at),
    expected_at_last_station: minute(train.eta_destination_at),
  };
}

const text = (value: unknown): string => (typeof value === "string" ? value : "");
const optionalText = (value: unknown): string | undefined =>
  typeof value === "string" && value ? value : undefined;

type Lookup = (args: Record<string, unknown>) => Promise<unknown>;

const LOOKUPS: Record<string, Lookup> = {
  async find_train(args) {
    const data = await railcore<{
      results: {
        train_number: string;
        train_name: string;
        source_station_code: string;
        destination_station_code: string;
        running_days: string[];
      }[];
    }>("/trains/search", { q: text(args["query"]), limit: 5 });
    return data.results.map((t) => ({
      train_number: t.train_number,
      train_name: t.train_name,
      from: t.source_station_code,
      to: t.destination_station_code,
      runs_on: t.running_days,
    }));
  },

  async find_station(args) {
    const data = await railcore<{
      results: { station_code: string; display_name: string; state: string | null }[];
    }>("/stations/search", { q: text(args["query"]), limit: 5 });
    return data.results.map((s) => ({
      code: s.station_code,
      name: s.display_name,
      state: s.state ?? undefined,
    }));
  },

  async train_live_status(args) {
    const train = await liveTrain(text(args["train_number"]), optionalText(args["date"]));
    const station = optionalText(args["station"]);
    const stops = (train.stations ?? []).filter((s) => s.is_stopping !== false);
    if (station) {
      const stop = findStop(train, station);
      return {
        ...trainHeader(train),
        stop: stop ? stopSummary(stop) : "this train does not stop there",
      };
    }
    return { ...trainHeader(train), stops: stops.map(stopSummary) };
  },

  async trains_between(args) {
    const data = await railcore<{
      journey_date: string;
      trains: {
        train_number: string;
        train_name: string;
        extended_train_name?: string;
        from_station_name: string;
        to_station_name: string;
        departure_time: string;
        arrival_time: string;
        duration_minutes: number;
      }[];
    }>("/routes/trains", {
      from: text(args["from"]).toUpperCase(),
      to: text(args["to"]).toUpperCase(),
      date: text(args["date"]),
    });
    return {
      date: data.journey_date,
      // Booked times only; these are not live.
      trains: data.trains.slice(0, 20).map((t) => ({
        train_number: t.train_number,
        train_name: t.extended_train_name ?? t.train_name,
        leaves_from: t.from_station_name,
        booked_departure: t.departure_time,
        reaches: t.to_station_name,
        booked_arrival: t.arrival_time,
        minutes: t.duration_minutes,
      })),
    };
  },

  async check_connection(args) {
    const station = text(args["station"]);
    const [first, current] = await Promise.all([
      liveTrain(text(args["arriving_train"]), optionalText(args["arriving_date"])),
      liveTrain(text(args["departing_train"]), optionalText(args["departing_date"])),
    ]);
    let next = current;
    const arrival = findStop(first, station);
    const arrivesAt = arrival?.eta ?? arrival?.scheduled_arrival;
    let departure = findStop(next, station);
    let departsAt = departure?.etd ?? departure?.scheduled_departure;
    // The run on its way now may have left before the traveller arrives; the one they can catch is the next day's.
    let laterRun = false;
    if (
      !optionalText(args["departing_date"]) &&
      !isCancelled(first) &&
      arrivesAt &&
      departsAt &&
      next.journey_date &&
      Date.parse(departsAt) < Date.parse(arrivesAt)
    ) {
      try {
        const following = await liveTrain(
          text(args["departing_train"]),
          dayAfter(next.journey_date),
        );
        const stop = findStop(following, station);
        const time = stop?.etd ?? stop?.scheduled_departure;
        if (time) {
          next = following;
          departure = stop;
          departsAt = time;
          laterRun = true;
        }
      } catch (error) {
        // No run the next day: the first answer stands.
        if (!(error instanceof RailcoreError)) throw error;
      }
    }
    const trains = { arriving: trainHeader(first), departing: trainHeader(next) };
    const cancelled = isCancelled(first) || isCancelled(next);
    if (!cancelled && (!arrivesAt || !departsAt)) {
      return {
        ...trains,
        problem:
          "one of the two trains has no time at that station; check the station and train numbers",
      };
    }
    const changeMinutes =
      typeof args["change_minutes"] === "number" ? args["change_minutes"] : undefined;
    const check = checkConnection({
      arrivesAt: arrivesAt ?? "",
      departsAt: departsAt ?? "",
      cancelled,
      ...(changeMinutes === undefined ? {} : { changeMinutes }),
    });
    return {
      ...trains,
      station: arrival?.station_name ?? departure?.station_name,
      expected_arrival: minute(arrivesAt),
      arrival_platform: arrival?.platform_number,
      expected_departure: minute(departsAt),
      departure_platform: departure?.platform_number,
      gap_minutes: check.gapMinutes,
      minutes_needed_to_change: check.changeMinutes,
      assumed_change_time: changeMinutes === undefined,
      verdict: check.verdict,
      note: laterRun
        ? "today's run of the departing train leaves before the traveller arrives; this is the following day's run, so tell them how long the wait is"
        : undefined,
    };
  },
};

const DATE = {
  type: "string",
  description:
    "The day the train leaves its FIRST station, YYYY-MM-DD, Indian time. Leave out for the run on its way now, or else the next one.",
};

interface RailTool {
  type: "function";
  name: string;
  description: string;
  parameters: Record<string, unknown>;
  // Optional fields stay optional, so the schema is not strict.
  strict: false;
}

const tool = (
  name: string,
  description: string,
  parameters: Record<string, unknown>,
): RailTool => ({
  type: "function",
  name,
  description,
  parameters,
  strict: false,
});

const RAW_TOOLS = [
  {
    type: "function" as const,
    name: "find_train",
    description:
      "Find a train's number from its name, or check a number. Use when the traveller names a train without a number.",
    parameters: {
      type: "object",
      properties: {
        query: { type: "string", description: "Train name or number, in English letters" },
      },
      required: ["query"],
      additionalProperties: false,
    },
  },
  {
    type: "function" as const,
    name: "find_station",
    description: "Find a station's code from its name or city, written in English letters.",
    parameters: {
      type: "object",
      properties: { query: { type: "string" } },
      required: ["query"],
      additionalProperties: false,
    },
  },
  {
    type: "function" as const,
    name: "train_live_status",
    description:
      "Where a train is right now, how late it is, and its booked and expected times and platform at its stops. Give `station` when only one stop matters.",
    parameters: {
      type: "object",
      properties: {
        train_number: { type: "string" },
        station: {
          type: "string",
          description: "Station code or name in English letters; optional",
        },
        date: DATE,
      },
      required: ["train_number"],
      additionalProperties: false,
    },
  },
  {
    type: "function" as const,
    name: "trains_between",
    description:
      "Trains between two stations on a date, with booked (not live) times. Needs station codes; use find_station first.",
    parameters: {
      type: "object",
      properties: {
        from: { type: "string", description: "Station code" },
        to: { type: "string", description: "Station code" },
        date: { type: "string", description: "YYYY-MM-DD" },
      },
      required: ["from", "to", "date"],
      additionalProperties: false,
    },
  },
  {
    type: "function" as const,
    name: "check_connection",
    description:
      "Work out from live data whether the traveller can change from one train to another at a station: expected arrival, expected departure, the gap in minutes and a verdict (safe, at_risk, broken, cancelled).",
    parameters: {
      type: "object",
      properties: {
        arriving_train: {
          type: "string",
          description: "Number of the train the traveller arrives on",
        },
        departing_train: { type: "string", description: "Number of the train they want to catch" },
        station: {
          type: "string",
          description: "Station where they change: code or name in English letters",
        },
        change_minutes: {
          type: "number",
          description:
            "Minutes the traveller says they need to change; leave out if they did not say",
        },
        arriving_date: DATE,
        departing_date: DATE,
      },
      required: ["arriving_train", "departing_train", "station"],
      additionalProperties: false,
    },
  },
];

export const RAIL_TOOLS: RailTool[] = RAW_TOOLS.map((t) =>
  tool(t.name, t.description, t.parameters),
);

// Always answers with JSON the assistant can read; a failure is an answer too, so it can say so aloud.
export async function runRailLookup(name: string, rawArguments: string): Promise<string> {
  const lookup = LOOKUPS[name];
  if (!lookup) return JSON.stringify({ problem: "unknown lookup" });
  try {
    const args = JSON.parse(rawArguments || "{}") as Record<string, unknown>;
    return JSON.stringify(await lookup(args));
  } catch (error) {
    if (!(error instanceof RailcoreError)) console.error("rail lookup failed", name, error);
    const status = error instanceof RailcoreError ? error.status : 0;
    const problem =
      status === 404 || status === 400
        ? "nothing found: no such train or station, or the train does not run on that date"
        : status === 429
          ? "the live train service has reached its limit for now; try again later"
          : "the live train service could not be reached just now";
    return JSON.stringify({ problem });
  }
}

export interface RunAtStation {
  // False when RailCore has no such run, or the train does not stop at the station.
  found: boolean;
  cancelled: boolean;
  // Reported real times, with their Indian time offset; missing until they happen.
  arrivedAt?: string;
  departedAt?: string;
}

// What one dated run of a train really did at a station. null: the service could not answer just now.
export async function runAtStation(
  trainNumber: string,
  runDate: string,
  station: string,
): Promise<RunAtStation | null> {
  try {
    const train = await liveTrain(trainNumber, runDate);
    if (isCancelled(train)) return { found: true, cancelled: true };
    const stop = findStop(train, station);
    if (!stop) return { found: false, cancelled: false };
    const out: RunAtStation = { found: true, cancelled: false };
    if (stop.actual_arrival) out.arrivedAt = stop.actual_arrival;
    if (stop.actual_departure) out.departedAt = stop.actual_departure;
    return out;
  } catch (error) {
    if (error instanceof RailcoreError && (error.status === 404 || error.status === 400)) {
      return { found: false, cancelled: false };
    }
    if (!(error instanceof RailcoreError)) console.error("run lookup failed", error);
    return null;
  }
}

export interface LiveConnectionResult {
  ok: boolean;
  // Set when ok is false: a plain sentence for the traveller.
  problem?: string;
  verdict?: "safe" | "at_risk" | "broken" | "cancelled";
  gapMinutes?: number | null;
  changeMinutes?: number;
  station?: string;
  expectedArrival?: string;
  arrivalPlatform?: string;
  expectedDeparture?: string;
  departurePlatform?: string;
  laterRun?: boolean;
  arriving?: LiveTrainLine;
  departing?: LiveTrainLine;
}

export interface LiveTrainLine {
  number: string;
  name?: string;
  runDate?: string;
  statusText?: string;
  lateByMinutes?: number;
  lastReported?: string;
}

// The same live check the voice assistant uses, shaped for the web page.
export async function liveConnection(input: {
  arrivingTrain: string;
  departingTrain: string;
  station: string;
  changeMinutes: number;
}): Promise<LiveConnectionResult> {
  const raw = JSON.parse(
    await runRailLookup(
      "check_connection",
      JSON.stringify({
        arriving_train: input.arrivingTrain,
        departing_train: input.departingTrain,
        station: input.station,
        change_minutes: input.changeMinutes,
      }),
    ),
  ) as Record<string, unknown>;
  const line = (value: unknown): LiveTrainLine | undefined => {
    if (!value || typeof value !== "object") return undefined;
    const t = value as Record<string, unknown>;
    const out: LiveTrainLine = { number: text(t["train_number"]) };
    const name = optionalText(t["train_name"]);
    const runDate = optionalText(t["run_date"]);
    const statusText = optionalText(t["status_text"]);
    const lastReported = optionalText(t["last_reported"]);
    if (name) out.name = name;
    if (runDate) out.runDate = runDate;
    if (statusText) out.statusText = statusText;
    if (lastReported) out.lastReported = lastReported;
    if (typeof t["late_by_minutes"] === "number") out.lateByMinutes = t["late_by_minutes"];
    return out;
  };
  const result: LiveConnectionResult = { ok: typeof raw["verdict"] === "string" };
  const arriving = line(raw["arriving"]);
  const departing = line(raw["departing"]);
  if (arriving) result.arriving = arriving;
  if (departing) result.departing = departing;
  if (!result.ok) {
    result.problem =
      optionalText(raw["problem"]) ?? "the live train service could not be reached just now";
    return result;
  }
  result.verdict = raw["verdict"] as NonNullable<LiveConnectionResult["verdict"]>;
  result.gapMinutes = typeof raw["gap_minutes"] === "number" ? raw["gap_minutes"] : null;
  result.changeMinutes = input.changeMinutes;
  result.laterRun = typeof raw["note"] === "string";
  const set = (
    key:
      "station" | "expectedArrival" | "arrivalPlatform" | "expectedDeparture" | "departurePlatform",
    from: string,
  ) => {
    const value = optionalText(raw[from]);
    if (value) result[key] = value;
  };
  set("station", "station");
  set("expectedArrival", "expected_arrival");
  set("arrivalPlatform", "arrival_platform");
  set("expectedDeparture", "expected_departure");
  set("departurePlatform", "departure_platform");
  return result;
}
