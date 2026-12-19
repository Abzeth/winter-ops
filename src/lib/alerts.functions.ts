import { createServerFn } from "@tanstack/react-start";
import { z } from "zod/v4";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

import { makeSpokenAlert } from "./alerts.server";
import { LanguageCode } from "./api-schemas/assistant";

const SpokenAlertInput = z.object({
  tripId: z.string().min(1).max(60),
  delayMinutes: z.number().int().min(0).max(600),
  cancelled: z.boolean(),
  changeMinutes: z.number().int().min(5).max(120),
  language: LanguageCode,
});

// Sign-in required: making a voice costs AI usage.
export const speakAlert = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => SpokenAlertInput.parse(d))
  .handler(async ({ data }) => makeSpokenAlert(data));
