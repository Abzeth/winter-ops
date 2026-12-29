// What the Live check shows on the website and the phone, worked out here so neither holds a copy of the rules.
import type { z } from "zod/v4";

import { makeSpokenLiveResult } from "./alerts.server";
import { logLiveCheck } from "./check-log.server";
import type { CheckLiveTrainsInput, CheckLiveTrainsOutput } from "./api-schemas/trips";
import { liveVerdictSentence } from "./live-text";
import { liveConnection, type LiveTrainLine } from "./railcore.server";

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
