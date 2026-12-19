// The scheduled trip check that runs in AWS Lambda (aws/trip-check.ts): decides whether a saved
// trip needs an emailed alert. Pure, so the same rule is tested here and bundled for Lambda.
import { alertKey, alertText, findTrip, formatTime, rankBackups, tripStatus } from "./trips";

export interface StoredTrip {
  tripId?: string | undefined;
  delayMinutes?: number | undefined;
  cancelled?: boolean | undefined;
  changeMinutes?: number | undefined;
  // The alert state last sent by email; the same state is never emailed twice.
  lastEmailedState?: string | undefined;
}

export interface EmailAlert {
  key: string;
  subject: string;
  message: string;
}

const COLOUR_WORD = { green: "GREEN", amber: "AMBER", red: "RED" } as const;

// null: nothing to send (unknown trip, safe connection, or this state was already emailed).
export function planEmailAlert(stored: StoredTrip): EmailAlert | null {
  const trip = stored.tripId ? findTrip(stored.tripId) : undefined;
  if (!trip) return null;
  const sim = { delayMinutes: stored.delayMinutes ?? 0, cancelled: stored.cancelled ?? false };
  const changeMinutes = stored.changeMinutes ?? 20;
  const status = tripStatus(trip, sim, changeMinutes);
  if (status.verdict === "safe") return null;
  const key = alertKey(trip, sim, changeMinutes);
  if (stored.lastEmailedState === key) return null;

  const backups = rankBackups(trip, sim, changeMinutes);
  const lines = backups.map(
    (r, i) =>
      `${i + 1}. ${r.backup.name} (${r.backup.mode}): leaves ${formatTime(r.departs)}, arrives ${formatTime(
        r.arrives,
      )}, about Rs ${r.backup.priceRupees}${
        r.keepsConnection === true
          ? " - keeps your onward connection"
          : r.keepsConnection === false
            ? " - misses your onward connection"
            : ""
      }`,
  );
  const message = [
    "DEMO DATA: this trip, its times and prices are made up, and the delay comes from the Demo Simulator. It is not live train information.",
    "",
    `Trip: ${trip.from} to ${trip.to}, changing at ${trip.via}`,
    `Status: ${COLOUR_WORD[status.colour]}`,
    "",
    alertText(trip, sim, changeMinutes),
    "",
    lines.length ? "Backups, best first:" : "No backup can still be reached from the demo options.",
    ...lines,
    "",
    "Sent by the Raahi trip check running in AWS Lambda.",
  ].join("\n");
  return {
    key,
    subject: `Raahi demo alert (${COLOUR_WORD[status.colour]}): ${trip.from} to ${trip.to}`,
    message,
  };
}
