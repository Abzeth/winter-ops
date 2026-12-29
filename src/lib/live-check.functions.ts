import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

import { CheckLiveTrainsInput } from "./api-schemas/trips";
import { liveTrainCheck } from "./trip-screens.server";

// The web and phone both speak only the result returned by the server's RailCore lookup.
export const checkLiveConnection = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => CheckLiveTrainsInput.parse(d))
  .handler(async ({ data, context }) => liveTrainCheck(data, context.userId));
