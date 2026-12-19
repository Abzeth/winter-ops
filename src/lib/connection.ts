// The connection rule, shared by the assistant's lookups and its tests.

export type ConnectionVerdict = "safe" | "at_risk" | "broken" | "cancelled";

export const DEFAULT_CHANGE_MINUTES = 20;

export interface ConnectionCheck {
  verdict: ConnectionVerdict;
  // Minutes between arriving and the next departure; null when a leg is cancelled.
  gapMinutes: number | null;
  changeMinutes: number;
}

export function checkConnection(input: {
  arrivesAt: string;
  departsAt: string;
  changeMinutes?: number;
  cancelled?: boolean;
}): ConnectionCheck {
  const changeMinutes = input.changeMinutes ?? DEFAULT_CHANGE_MINUTES;
  if (input.cancelled) return { verdict: "cancelled", gapMinutes: null, changeMinutes };
  const gapMinutes = Math.floor(
    (Date.parse(input.departsAt) - Date.parse(input.arrivesAt)) / 60_000,
  );
  if (Number.isNaN(gapMinutes)) throw new Error("connection times could not be read");
  const verdict = gapMinutes < 0 ? "broken" : gapMinutes < changeMinutes ? "at_risk" : "safe";
  return { verdict, gapMinutes, changeMinutes };
}
