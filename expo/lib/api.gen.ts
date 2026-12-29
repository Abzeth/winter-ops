// lovable-skill: expo-backend-api@14. Generated from src/routes/api/public/ by `bun run gen:api`; do not edit.
import { api, setTokenProvider } from "./lovable-api";
import { getAccessToken } from "./api-auth";

export { ApiError } from "./lovable-api";

setTokenProvider(getAccessToken);

// An enum value in a response that this build was not generated with reaches screens as this literal.
export const UNKNOWN_ENUM_VALUE = "__unknown__";

interface EnumShape {
  enum?: unknown[];
  props?: Record<string, EnumShape>;
  items?: EnumShape;
  anyOf?: Record<string, EnumShape>;
}

function _knownEnums(value: unknown, shape: EnumShape): unknown {
  if (shape.enum) return shape.enum.includes(value) ? value : UNKNOWN_ENUM_VALUE;
  if (shape.anyOf) {
    const branch = shape.anyOf[value === null ? "null" : Array.isArray(value) ? "array" : typeof value];
    return branch ? _knownEnums(value, branch) : value;
  }
  if (Array.isArray(value)) {
    const items = shape.items;
    return items ? value.map((item) => _knownEnums(item, items)) : value;
  }
  if (value !== null && typeof value === "object" && shape.props) {
    const record = value as Record<string, unknown>;
    for (const [key, prop] of Object.entries(shape.props)) {
      if (Object.prototype.hasOwnProperty.call(record, key)) record[key] = _knownEnums(record[key], prop);
    }
  }
  return value;
}

export interface AskAssistantInput {
  language:
    | "en"
    | "hi"
    | "bn"
    | "te"
    | "mr"
    | "ta"
    | "ur"
    | "gu"
    | "kn"
    | "ml"
    | "or"
    | "pa"
    | "as"
    | "mai"
    | "sa"
    | "ne"
    | "kok"
    | "sd"
    | "doi"
    | "ks"
    | "mni"
    | "brx"
    | "sat";
  audioBase64?: string;
  audioMime?: string;
  text?: string;
  /**
   * @maxItems 12
   */
  history?: {
    role: "user" | "assistant";
    text: string;
  }[];
}
export interface AskAssistantOutput {
  heard: string;
  reply: string;
  audioBase64: string | null;
  audioMime: string;
}
/** Hear the traveller (recording or typed text) and answer in their language, as text and speech. */
export function askAssistant(input: AskAssistantInput): Promise<AskAssistantOutput> {
  return api.post<AskAssistantOutput>(`/api/public/assistant`, input);
}

export interface CheckLiveTrainsInput {
  arrivingTrain: string;
  departingTrain: string;
  station: string;
  changeMinutes: number;
  language:
    | "en"
    | "hi"
    | "bn"
    | "te"
    | "mr"
    | "ta"
    | "ur"
    | "gu"
    | "kn"
    | "ml"
    | "or"
    | "pa"
    | "as"
    | "mai"
    | "sa"
    | "ne"
    | "kok"
    | "sd"
    | "doi"
    | "ks"
    | "mni"
    | "brx"
    | "sat";
}
export interface CheckLiveTrainsOutput {
  ok: boolean;
  problem: string | null;
  colour: ("green" | "amber" | "red" | "__unknown__") | null;
  summary: string | null;
  arriving: {
    title: string;
    note: string;
  } | null;
  departing: {
    title: string;
    note: string;
  } | null;
  arrivalLine: string | null;
  departureLine: string | null;
  spokenText: string | null;
  audioBase64: string | null;
  audioMime: string;
}
/** Check from live RailCore data whether a change between two real trains works, and read the result aloud. */
export function checkLiveTrains(input: CheckLiveTrainsInput): Promise<CheckLiveTrainsOutput> {
  return api.post<CheckLiveTrainsOutput>(`/api/public/live-check`, input).then((data) => _knownEnums(data, {"props":{"colour":{"anyOf":{"string":{"enum":["green","amber","red"]}}}}}) as CheckLiveTrainsOutput);
}

export interface DeleteAccountOutput {
  deleted: true | "__unknown__";
}
/** Delete the signed-in traveller's own account for good. */
export function deleteAccount(): Promise<DeleteAccountOutput> {
  return api.delete<DeleteAccountOutput>(`/api/public/account`).then((data) => _knownEnums(data, {"props":{"deleted":{"enum":[true]}}}) as DeleteAccountOutput);
}

export interface GetTripBoardOutput {
  trips: {
    id: string;
    from: string;
    via: string;
    to: string;
    leaves: string;
  }[];
  saved: {
    tripId: string;
    delayMinutes: number;
    cancelled: boolean;
    changeMinutes: number;
  } | null;
}
/** The demo trips to pick from and the trip kept in the traveller's account. */
export function getTripBoard(): Promise<GetTripBoardOutput> {
  return api.get<GetTripBoardOutput>(`/api/public/trip-board`);
}

export interface SpeakTripAlertInput {
  tripId: string;
  delayMinutes: number;
  cancelled: boolean;
  changeMinutes: number;
  language:
    | "en"
    | "hi"
    | "bn"
    | "te"
    | "mr"
    | "ta"
    | "ur"
    | "gu"
    | "kn"
    | "ml"
    | "or"
    | "pa"
    | "as"
    | "mai"
    | "sa"
    | "ne"
    | "kok"
    | "sd"
    | "doi"
    | "ks"
    | "mni"
    | "brx"
    | "sat";
}
export interface SpeakTripAlertOutput {
  text: string;
  audioBase64: string | null;
  audioMime: string;
}
/** The demo trip's alert, as text and speech in the chosen language. */
export function speakTripAlert(input: SpeakTripAlertInput): Promise<SpeakTripAlertOutput> {
  return api.post<SpeakTripAlertOutput>(`/api/public/trip-alert`, input);
}

export interface WatchTripInput {
  tripId: string;
  delayMinutes: number;
  cancelled: boolean;
  changeMinutes: number;
  language:
    | "en"
    | "hi"
    | "bn"
    | "te"
    | "mr"
    | "ta"
    | "ur"
    | "gu"
    | "kn"
    | "ml"
    | "or"
    | "pa"
    | "as"
    | "mai"
    | "sa"
    | "ne"
    | "kok"
    | "sd"
    | "doi"
    | "ks"
    | "mni"
    | "brx"
    | "sat";
  save?: boolean;
}
export interface WatchTripOutput {
  tripId: string;
  from: string;
  via: string;
  to: string;
  colour: "green" | "amber" | "red" | "__unknown__";
  summary: string;
  leg1: {
    name: string;
    departs: string;
    bookedArrival: string;
    expectedArrival: string;
    cancelled: boolean;
    delayMinutes: number;
  };
  leg2: {
    name: string;
    departs: string;
    arrives: string;
  };
  backups: {
    id: string;
    name: string;
    mode: string;
    from: string;
    to: string;
    departs: string;
    arrives: string;
    priceRupees: number;
    keepsConnection: boolean | null;
  }[];
  saved: boolean;
  newAlert: boolean;
}
/** Keep the chosen demo trip in the account and return its status, legs and ranked backups. */
export function watchTrip(input: WatchTripInput): Promise<WatchTripOutput> {
  return api.post<WatchTripOutput>(`/api/public/trip-watch`, input).then((data) => _knownEnums(data, {"props":{"colour":{"enum":["green","amber","red"]}}}) as WatchTripOutput);
}
