import { createServerFn } from "@tanstack/react-start";
import { z } from "zod/v4";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

import { makeSpokenLiveResult } from "./alerts.server";
import { LanguageCode } from "./api-schemas/assistant";
import { liveConnection } from "./railcore.server";

const LiveCheckInput = z.object({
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
});

// Sign-in required: every check spends lookups from the RailCore plan.
export const checkLiveConnection = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => LiveCheckInput.parse(d))
  .handler(async ({ data }) => liveConnection(data));

const short = (max: number) => z.string().trim().min(1).max(max).optional();
const Train = z
  .object({
    number: z.string().trim().min(1).max(8),
    name: short(60),
    lateByMinutes: z.number().min(-1440).max(2880).optional(),
  })
  .optional();
const LiveSpeechInput = z.object({
  language: LanguageCode,
  result: z.object({
    verdict: z.enum(["safe", "at_risk", "broken", "cancelled"]),
    gapMinutes: z.number().min(-10080).max(10080).nullable().optional(),
    changeMinutes: z.number().int().min(5).max(120).optional(),
    station: short(60),
    expectedArrival: short(20),
    arrivalPlatform: short(6),
    expectedDeparture: short(20),
    departurePlatform: short(6),
    laterRun: z.boolean().optional(),
    arriving: Train,
    departing: Train,
  }),
});

// Reads a live result aloud in the chosen language. Sign-in required: making a voice costs usage.
export const speakLiveResult = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => LiveSpeechInput.parse(d))
  .handler(async ({ data }) => makeSpokenLiveResult(data.result, data.language));
