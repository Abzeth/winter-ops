import { createServerFn } from "@tanstack/react-start";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

import { AskAssistantInput } from "./api-schemas/assistant";
import { converse } from "./assistant.server";

// The web page's way to talk to Raahi; the phone uses the same pipeline through its own operation.
// Sign-in required: listening, thinking and speaking all cost usage.
export const askRaahi = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => AskAssistantInput.parse(d))
  .handler(async ({ data, context }) => converse(data, context.userId));
