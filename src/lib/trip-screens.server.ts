// What the phone's trip screens show, worked out here so the phone holds no copy of the rules.
import type { z } from "zod/v4";

import { makeSpokenLiveResult } from "./alerts.server";
import { logLiveCheck } from "./check-log.server";
import type {
  CheckLiveTrainsInput,
  CheckLiveTrainsOutput,
  TripBoardOutput,
  WatchTripInput,
  WatchTripOutput,
} from "./api-schemas/trips";
import { liveVerdictSentence } from "./live-text";
import { liveConnection, type LiveTrainLine } from "./railcore.server";
import { getSavedTrip, saveTrip } from "./trip-store.server";
import { DEMO_TRIPS, alertText, findTrip, formatTime, rankBackups, tripStatus } from "./trips";

export async function tripBoard(userId: string): Promise<z.input<typeof TripBoardOutput>> {
  let saved: z.input<typeof TripBoardOutput>["saved"] = null;
  try {
    const trip = await getSavedTrip(userId);
    if (trip) {
      saved = {
        tripId: trip.tripId,
        delayMinutes: trip.delayMinutes,
        cancelled: trip.cancelled,
        changeMinutes: trip.changeMinutes,
      };
    }
  } catch (error) {
    // The demo trips still work without the saved one.
    console.error("saved trip could not be read", error);
  }
  return {
    trips: DEMO_TRIPS.map((t) => ({
      id: t.id,
      from: t.from,
      via: t.via,
      to: t.to,
      leaves: formatTime(t.leg1.departs),
    })),
    saved,
  };
}

// null: no such demo trip.
export async function watchTrip(
  userId: string,
  input: z.output<typeof WatchTripInput>,
): Promise<z.input<typeof WatchTripOutput> | null> {
  const trip = findTrip(input.tripId);
  if (!trip) return null;
  const sim = { delayMinutes: input.delayMinutes, cancelled: input.cancelled };
  const status = tripStatus(trip, sim, input.changeMinutes);
  let saved = false;
  let newAlert = false;
  if (input.save === false) {
    saved = true;
  } else {
    try {
      const { save: _unused, ...rest } = input;
      void _unused;
      newAlert = (await saveTrip(userId, rest)).newAlert;
      saved = true;
    } catch (error) {
      console.error("trip could not be saved", error);
    }
  }
  return {
    tripId: trip.id,
    from: trip.from,
    via: trip.via,
    to: trip.to,
    colour: status.colour,
    summary: alertText(trip, sim, input.changeMinutes),
    leg1: {
      name: trip.leg1.name,
      departs: formatTime(trip.leg1.departs),
      bookedArrival: formatTime(trip.leg1.arrives),
      expectedArrival: formatTime(status.leg1Arrives),
      cancelled: input.cancelled,
      delayMinutes: input.delayMinutes,
    },
    leg2: {
      name: trip.leg2.name,
      departs: formatTime(trip.leg2.departs),
      arrives: formatTime(trip.leg2.arrives),
    },
    backups: rankBackups(trip, sim, input.changeMinutes).map((r) => ({
      id: r.backup.id,
      name: r.backup.name,
      mode: r.backup.mode,
      from: r.leg === 1 ? trip.from : trip.via,
      to: r.leg === 1 ? trip.via : trip.to,
      departs: formatTime(r.departs),
      arrives: formatTime(r.arrives),
      priceRupees: r.backup.priceRupees,
      keepsConnection: r.keepsConnection,
    })),
    saved,
    newAlert,
  };
}

function trainLine(train: LiveTrainLine | undefined) {
  if (!train) return null;
  const state =
    train.lateByMinutes === undefined
      ? (train.statusText ?? "No delay reported")
      : train.lateByMinutes > 0
        ? `${train.lateByMinutes} min late`
        : "On time";
  return {
    title: `${train.number} ${train.name ?? ""}`.trim(),
    note: train.lastReported ? `${state} · reported ${train.lastReported.slice(-5)}` : state,
  };
}

const COLOURS = { safe: "green", at_risk: "amber", broken: "red", cancelled: "red" } as const;

export async function liveTrainCheck(
  input: z.output<typeof CheckLiveTrainsInput>,
  // The signed-in traveller, whose research log receives the verdict.
  userId?: string,
): Promise<z.input<typeof CheckLiveTrainsOutput>> {
  const result = await liveConnection(input);
  // Logged while the voice is made; a failed log never fails the check.
  const logged = userId
    ? logLiveCheck(userId, input, result).catch((error: unknown) => {
        console.error("live check could not be logged", error);
      })
    : null;
  const base = {
    arriving: trainLine(result.arriving),
    departing: trainLine(result.departing),
    audioMime: "audio/wav",
  };
  if (!result.ok || !result.verdict) {
    return {
      ...base,
      ok: false,
      problem: result.problem ?? "the live train service could not be reached just now",
      colour: null,
      summary: null,
      arrivalLine: null,
      departureLine: null,
      spokenText: null,
      audioBase64: null,
    };
  }
  let spoken: Awaited<ReturnType<typeof makeSpokenLiveResult>> | null = null;
  try {
    spoken = await makeSpokenLiveResult(result, input.language);
  } catch (error) {
    // The written result still stands when the voice cannot be made.
    console.error("live result could not be spoken", error);
  }
  await logged;
  const line = (label: string, time: string | undefined, platform: string | undefined) =>
    time ? `${label} ${time.slice(-5)}${platform ? `, platform ${platform}` : ""}` : null;
  return {
    ...base,
    ok: true,
    problem: null,
    colour: COLOURS[result.verdict],
    summary: `${liveVerdictSentence(result)}${result.laterRun ? " The onward train is the next day's run." : ""}`,
    arrivalLine: line(
      `Expected at ${result.station ?? "the station"}`,
      result.expectedArrival,
      result.arrivalPlatform,
    ),
    departureLine: line("Onward train leaves", result.expectedDeparture, result.departurePlatform),
    spokenText: spoken?.text ?? null,
    audioBase64: spoken?.audioBase64 ?? null,
    audioMime: spoken?.audioMime ?? "audio/wav",
  };
}
