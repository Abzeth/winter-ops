import { createServerFn } from "@tanstack/react-start";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

import { evaluation, fillOutcomes } from "./check-log.server";

// The signed-in traveller's own Live check log and its percentages.
export const getEvaluation = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => evaluation(context.userId));

// Completes due checks with the real train times from RailCore.
export const fillCheckOutcomes = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => fillOutcomes(context.userId));
