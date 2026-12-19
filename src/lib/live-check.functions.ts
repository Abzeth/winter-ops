import { createServerFn } from "@tanstack/react-start";
import { z } from "zod/v4";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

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
