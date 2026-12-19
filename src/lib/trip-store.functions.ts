import { createServerFn } from "@tanstack/react-start";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

import { SavedTrip, getSavedTrip, saveTrip } from "./trip-store.server";

export const getMyTrip = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => getSavedTrip(context.userId));

export const saveMyTrip = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => SavedTrip.parse(d))
  .handler(async ({ data, context }) => saveTrip(context.userId, data));
