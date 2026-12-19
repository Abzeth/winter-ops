// The traveller's saved trip, preferences and last alerted state, kept in one DynamoDB item per user.
import { z } from "zod/v4";

import { LanguageCode } from "./api-schemas/assistant";
import { AwsError, dynamo } from "./aws.server";
import { alertKey, alertText, findTrip, formatTime, rankBackups, tripStatus } from "./trips";

const TABLE = "raahi-trips";

export const SavedTrip = z.object({
  tripId: z.string().min(1).max(60),
  delayMinutes: z.number().int().min(0).max(600),
  cancelled: z.boolean(),
  changeMinutes: z.number().int().min(5).max(120),
  language: LanguageCode,
});
export type SavedTrip = z.infer<typeof SavedTrip>;

type Attr = { S: string } | { N: string } | { BOOL: boolean };
type Item = Record<string, Attr | undefined>;

const key = (userId: string) => ({ pk: { S: `USER#${userId}` }, sk: { S: "TRIP" } });
const str = (a: Attr | undefined) => (a && "S" in a ? a.S : undefined);
const num = (a: Attr | undefined) => (a && "N" in a ? Number(a.N) : undefined);
const bool = (a: Attr | undefined) => (a && "BOOL" in a ? a.BOOL : undefined);

export async function getSavedTrip(userId: string): Promise<SavedTrip | null> {
  const { Item: item } = await dynamo<{ Item?: Item }>("GetItem", { TableName: TABLE, Key: key(userId) });
  if (!item) return null;
  const parsed = SavedTrip.safeParse({
    tripId: str(item["tripId"]),
    delayMinutes: num(item["delayMinutes"]),
    cancelled: bool(item["cancelled"]),
    changeMinutes: num(item["changeMinutes"]),
    language: str(item["language"]),
  });
  return parsed.success && findTrip(parsed.data.tripId) ? parsed.data : null;
}

// Saves the trip and reports whether its state calls for an alert that was not given before.
export async function saveTrip(userId: string, saved: SavedTrip): Promise<{ newAlert: boolean }> {
  const trip = findTrip(saved.tripId);
  if (!trip) throw new Error("Unknown demo trip");
  const sim = { delayMinutes: saved.delayMinutes, cancelled: saved.cancelled };
  const values = {
    ":t": { S: saved.tripId },
    ":d": { N: String(saved.delayMinutes) },
    ":c": { BOOL: saved.cancelled },
    ":m": { N: String(saved.changeMinutes) },
    ":l": { S: saved.language },
    ":u": { S: new Date().toISOString() },
  };
  const set = "tripId = :t, delayMinutes = :d, cancelled = :c, changeMinutes = :m, #lang = :l, updatedAt = :u";
  const names = { "#lang": "language" };

  if (tripStatus(trip, sim, saved.changeMinutes).verdict !== "safe") {
    // Only moves last_alerted_state when it differs, so the same delay is alerted once.
    try {
      await dynamo("UpdateItem", {
        TableName: TABLE,
        Key: key(userId),
        UpdateExpression: `SET ${set}, lastAlertedState = :a`,
        ConditionExpression: "attribute_not_exists(lastAlertedState) OR lastAlertedState <> :a",
        ExpressionAttributeNames: names,
        ExpressionAttributeValues: { ...values, ":a": { S: alertKey(trip, sim, saved.changeMinutes) } },
      });
      return { newAlert: true };
    } catch (error) {
      if (!(error instanceof AwsError) || error.code !== "ConditionalCheckFailedException") throw error;
    }
  }
  await dynamo("UpdateItem", {
    TableName: TABLE,
    Key: key(userId),
    UpdateExpression: `SET ${set}`,
    ExpressionAttributeNames: names,
    ExpressionAttributeValues: values,
  });
  return { newAlert: false };
}

// What the voice assistant hears when it looks up the traveller's saved trip.
export async function savedTripLookup(userId: string): Promise<string> {
  try {
    const saved = await getSavedTrip(userId);
    if (!saved) {
      return JSON.stringify({
        saved_trip: null,
        note: "The traveller has no saved trip. They can pick one on the Raahi web page while signed in.",
      });
    }
    const trip = findTrip(saved.tripId);
    if (!trip) return JSON.stringify({ saved_trip: null });
    const sim = { delayMinutes: saved.delayMinutes, cancelled: saved.cancelled };
    const status = tripStatus(trip, sim, saved.changeMinutes);
    return JSON.stringify({
      demo_data: true,
      note: "This is a demo trip with made-up times and prices and a simulated delay. Say that it is a demo trip, not live train information.",
      from: trip.from,
      change_at: trip.via,
      to: trip.to,
      leg1: { name: trip.leg1.name, departs: formatTime(trip.leg1.departs), expected_arrival: formatTime(status.leg1Arrives), cancelled: saved.cancelled, delay_minutes: saved.delayMinutes },
      leg2: { name: trip.leg2.name, departs: formatTime(trip.leg2.departs), arrives: formatTime(trip.leg2.arrives) },
      verdict: status.verdict,
      gap_minutes: status.gapMinutes,
      change_minutes_needed: saved.changeMinutes,
      summary: alertText(trip, sim, saved.changeMinutes),
      backups_best_first: rankBackups(trip, sim, saved.changeMinutes).map((r) => ({
        name: r.backup.name,
        mode: r.backup.mode,
        departs: formatTime(r.departs),
        arrives: formatTime(r.arrives),
        price_rupees: r.backup.priceRupees,
      })),
    });
  } catch (error) {
    console.error("saved trip lookup failed", error);
    return JSON.stringify({ problem: "the saved trip could not be read just now" });
  }
}
