// Demo two-leg trips, the buffer status shown on the route card and the backup ranking.
// Every trip, time and price here is made up for the demo; the page labels it as such.
import { checkConnection, DEFAULT_CHANGE_MINUTES, type ConnectionVerdict } from "./connection";

export type Mode = "train" | "bus" | "cab";

// Times are minutes after midnight, Indian time.
export interface Leg {
  name: string;
  mode: Mode;
  departs: number;
  arrives: number;
}

export interface Backup {
  id: string;
  mode: Mode;
  name: string;
  // null: leaves whenever the traveller is ready (a cab).
  departs: number | null;
  durationMinutes: number;
  priceRupees: number;
}

export interface DemoTrip {
  id: string;
  from: string;
  via: string;
  to: string;
  leg1: Leg;
  leg2: Leg;
  // leg1: other ways from `from` to `via`; leg2: other ways from `via` to `to`.
  backups: { leg1: Backup[]; leg2: Backup[] };
}

export interface Simulation {
  delayMinutes: number;
  cancelled: boolean;
}

const at = (hours: number, minutes: number) => hours * 60 + minutes;

export const DEMO_TRIPS: DemoTrip[] = [
  {
    id: "chennai-madurai",
    from: "Chennai",
    via: "Tiruchirappalli",
    to: "Madurai",
    leg1: { name: "Morning Express", mode: "train", departs: at(6, 0), arrives: at(11, 10) },
    leg2: { name: "Midday Passenger", mode: "train", departs: at(11, 45), arrives: at(14, 30) },
    backups: {
      leg1: [
        { id: "cm-1-train", mode: "train", name: "Day Superfast", departs: at(7, 15), durationMinutes: 300, priceRupees: 310 },
        { id: "cm-1-bus", mode: "bus", name: "AC state bus", departs: at(6, 30), durationMinutes: 360, priceRupees: 450 },
        { id: "cm-1-cab", mode: "cab", name: "Intercity cab", departs: null, durationMinutes: 330, priceRupees: 5200 },
      ],
      leg2: [
        { id: "cm-2-train", mode: "train", name: "Afternoon Intercity", departs: at(13, 5), durationMinutes: 150, priceRupees: 140 },
        { id: "cm-2-bus", mode: "bus", name: "Point-to-point bus", departs: at(12, 10), durationMinutes: 180, priceRupees: 190 },
        { id: "cm-2-cab", mode: "cab", name: "Intercity cab", departs: null, durationMinutes: 150, priceRupees: 2600 },
      ],
    },
  },
  {
    id: "mumbai-kolhapur",
    from: "Mumbai",
    via: "Pune",
    to: "Kolhapur",
    leg1: { name: "Deccan Morning Express", mode: "train", departs: at(7, 0), arrives: at(10, 20) },
    leg2: { name: "Sahyadri Day Express", mode: "train", departs: at(10, 55), arrives: at(16, 10) },
    backups: {
      leg1: [
        { id: "mk-1-train", mode: "train", name: "Intercity Express", departs: at(7, 10), durationMinutes: 185, priceRupees: 180 },
        { id: "mk-1-bus", mode: "bus", name: "AC expressway bus", departs: at(7, 15), durationMinutes: 210, priceRupees: 560 },
        { id: "mk-1-cab", mode: "cab", name: "Expressway cab", departs: null, durationMinutes: 180, priceRupees: 3400 },
      ],
      leg2: [
        { id: "mk-2-train", mode: "train", name: "Afternoon Express", departs: at(12, 30), durationMinutes: 330, priceRupees: 260 },
        { id: "mk-2-bus", mode: "bus", name: "AC sleeper bus", departs: at(11, 30), durationMinutes: 300, priceRupees: 520 },
        { id: "mk-2-cab", mode: "cab", name: "Intercity cab", departs: null, durationMinutes: 270, priceRupees: 4800 },
      ],
    },
  },
  {
    id: "bengaluru-ooty",
    from: "Bengaluru",
    via: "Mysuru",
    to: "Ooty",
    leg1: { name: "Morning Shuttle Express", mode: "train", departs: at(6, 15), arrives: at(8, 30) },
    leg2: { name: "Hill route bus", mode: "bus", departs: at(9, 5), arrives: at(13, 20) },
    backups: {
      leg1: [
        { id: "bo-1-train", mode: "train", name: "Intercity Express", departs: at(7, 0), durationMinutes: 150, priceRupees: 120 },
        { id: "bo-1-bus", mode: "bus", name: "AC state bus", departs: at(6, 30), durationMinutes: 195, priceRupees: 240 },
        { id: "bo-1-cab", mode: "cab", name: "Highway cab", departs: null, durationMinutes: 165, priceRupees: 2900 },
      ],
      leg2: [
        { id: "bo-2-bus", mode: "bus", name: "Deluxe hill bus", departs: at(10, 0), durationMinutes: 270, priceRupees: 310 },
        { id: "bo-2-van", mode: "bus", name: "Shared tempo traveller", departs: at(9, 40), durationMinutes: 255, priceRupees: 450 },
        { id: "bo-2-cab", mode: "cab", name: "Hill cab", departs: null, durationMinutes: 225, priceRupees: 3800 },
      ],
    },
  },
];

export function findTrip(id: string): DemoTrip | undefined {
  return DEMO_TRIPS.find((trip) => trip.id === id);
}

export function formatTime(minutes: number): string {
  const inDay = ((Math.round(minutes) % 1440) + 1440) % 1440;
  const hh = String(Math.floor(inDay / 60)).padStart(2, "0");
  const mm = String(inDay % 60).padStart(2, "0");
  return `${hh}:${mm}`;
}

const iso = (minutes: number) => new Date(Date.UTC(2026, 0, 1) + minutes * 60_000).toISOString();

export type Colour = "green" | "amber" | "red";

export interface TripStatus {
  verdict: ConnectionVerdict;
  colour: Colour;
  // Minutes left to change; null when leg 1 is cancelled.
  gapMinutes: number | null;
  changeMinutes: number;
  // When leg 1 is now expected at the change station.
  leg1Arrives: number;
}

// Green: enough time to change. Amber: less than the traveller needs. Red: missed or cancelled.
export function tripStatus(
  trip: DemoTrip,
  sim: Simulation,
  changeMinutes: number = DEFAULT_CHANGE_MINUTES,
): TripStatus {
  const leg1Arrives = trip.leg1.arrives + sim.delayMinutes;
  const check = checkConnection({
    arrivesAt: iso(leg1Arrives),
    departsAt: iso(trip.leg2.departs),
    changeMinutes,
    cancelled: sim.cancelled,
  });
  const colour: Colour =
    check.verdict === "safe" ? "green" : check.verdict === "at_risk" ? "amber" : "red";
  return { ...check, colour, leg1Arrives };
}

export interface RankedBackup {
  backup: Backup;
  // Which leg it replaces.
  leg: 1 | 2;
  departs: number;
  arrives: number;
  // Only for leg 1 replacements: whether the booked leg 2 can still be caught.
  keepsConnection: boolean | null;
  // Lower is better.
  score: number;
}

// Every ₹10 counts like one minute of arriving late; losing the booked onward leg costs two hours.
const RUPEES_PER_MINUTE = 10;
const LOST_CONNECTION_PENALTY = 120;

// Best first. Empty while the connection is safe.
export function rankBackups(
  trip: DemoTrip,
  sim: Simulation,
  changeMinutes: number = DEFAULT_CHANGE_MINUTES,
): RankedBackup[] {
  const status = tripStatus(trip, sim, changeMinutes);
  if (status.verdict === "safe") return [];

  let ranked: RankedBackup[];
  if (sim.cancelled) {
    // Replace leg 1: the traveller is at the origin from the booked departure time.
    ranked = trip.backups.leg1
      .filter((b) => b.departs === null || b.departs >= trip.leg1.departs)
      .map((backup) => {
        const departs = backup.departs ?? trip.leg1.departs;
        const arrives = departs + backup.durationMinutes;
        const keepsConnection =
          checkConnection({ arrivesAt: iso(arrives), departsAt: iso(trip.leg2.departs), changeMinutes })
            .verdict === "safe";
        const score =
          arrives -
          trip.leg1.arrives +
          backup.priceRupees / RUPEES_PER_MINUTE +
          (keepsConnection ? 0 : LOST_CONNECTION_PENALTY);
        return { backup, leg: 1 as const, departs, arrives, keepsConnection, score };
      });
  } else {
    // Replace leg 2: only options the traveller can still reach after changing.
    const ready = status.leg1Arrives + changeMinutes;
    ranked = trip.backups.leg2
      .filter((b) => b.departs === null || b.departs >= ready)
      .map((backup) => {
        const departs = backup.departs ?? ready;
        const arrives = departs + backup.durationMinutes;
        const score = arrives - trip.leg2.arrives + backup.priceRupees / RUPEES_PER_MINUTE;
        return { backup, leg: 2 as const, departs, arrives, keepsConnection: null, score };
      });
  }
  return ranked.sort((a, b) => a.score - b.score || a.backup.priceRupees - b.backup.priceRupees);
}

// Identifies one alert-worthy state, so the same delay is never announced twice.
export function alertKey(trip: DemoTrip, sim: Simulation, changeMinutes: number): string {
  const status = tripStatus(trip, sim, changeMinutes);
  return `${trip.id}:${status.verdict}:${sim.cancelled ? "cancelled" : sim.delayMinutes}:${changeMinutes}`;
}

// The alert in plain English; other languages are made from this on the server.
export function alertText(trip: DemoTrip, sim: Simulation, changeMinutes: number): string {
  const status = tripStatus(trip, sim, changeMinutes);
  const best = rankBackups(trip, sim, changeMinutes)[0];
  const backupLine = best
    ? ` Your best backup is the ${best.backup.name}, a ${best.backup.mode}, leaving ${
        best.leg === 1 ? trip.from : trip.via
      } at ${formatTime(best.departs)} and reaching ${best.leg === 1 ? trip.via : trip.to} at ${formatTime(
        best.arrives,
      )}, for about ${best.backup.priceRupees} rupees.${
        best.keepsConnection === true
          ? ` You would still catch the ${trip.leg2.name} to ${trip.to}.`
          : best.keepsConnection === false
            ? ` You would miss the ${trip.leg2.name}, so you will need a later way on to ${trip.to}.`
            : ""
      }`
    : status.verdict === "safe"
      ? ""
      : " There is no backup you can still reach from the demo options.";

  const late = sim.delayMinutes > 0 ? `The ${trip.leg1.name} is running ${sim.delayMinutes} minutes late. ` : "";
  switch (status.verdict) {
    case "safe":
      return `${late}Your change at ${trip.via} is safe. You will have ${status.gapMinutes} minutes to catch the ${trip.leg2.name} to ${trip.to}.`;
    case "at_risk":
      return `${late}Your change at ${trip.via} is at risk. You will have only ${status.gapMinutes} minutes, and you need ${changeMinutes}.${backupLine}`;
    case "broken":
      return `${late}You will miss the ${trip.leg2.name} at ${trip.via}. It leaves ${Math.abs(
        status.gapMinutes ?? 0,
      )} minutes before you arrive.${backupLine}`;
    case "cancelled":
      return `The ${trip.leg1.name} from ${trip.from} to ${trip.via} is cancelled.${backupLine}`;
  }
}
