import { z } from "zod/v4";

import { LanguageCode } from "./assistant";

// The live two-train check, shared by the website and the phone.

export const CheckLiveTrainsInput = z.object({
  arrivingTrain: z
    .string()
    .trim()
    .regex(/^[0-9A-Za-z]{4,6}$/),
  departingTrain: z
    .string()
    .trim()
    .regex(/^[0-9A-Za-z]{4,6}$/),
  station: z.string().trim().min(2).max(40),
  changeMinutes: z.number().int().min(5).max(120),
  language: LanguageCode,
});

const LiveTrain = z.object({ title: z.string(), note: z.string() }).nullable();

export const CheckLiveTrainsOutput = z.object({
  // False when the check could not be made; `problem` then says why in plain words.
  ok: z.boolean(),
  problem: z.string().nullable(),
  colour: z.enum(["green", "amber", "red"]).nullable(),
  // One sentence with the verdict, in English.
  summary: z.string().nullable(),
  arriving: LiveTrain,
  departing: LiveTrain,
  arrivalLine: z.string().nullable(),
  departureLine: z.string().nullable(),
  // The result as it is read aloud, in the chosen language.
  spokenText: z.string().nullable(),
  audioBase64: z.string().nullable(),
  audioMime: z.string(),
});
