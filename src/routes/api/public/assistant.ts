import { createFileRoute } from "@tanstack/react-router";

import { apiError, apiHandlers, apiPost } from "@/lib/api-route";
import { AskAssistantInput, AskAssistantOutput } from "@/lib/api-schemas/assistant";

export const Route = createFileRoute("/api/public/assistant")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "askAssistant",
        summary:
          "Hear the traveller (recording or typed text) and answer in their language, as text and speech.",
        input: AskAssistantInput,
        output: AskAssistantOutput,
        handler: async ({ input, userId }) => {
          const { converse } = await import("@/lib/assistant.server");
          const turn = await converse(input, userId);
          if (!turn.ok) {
            if (turn.problem === "unreadable") throw apiError(400, "Recording could not be read");
            if (turn.problem === "too_short") throw apiError(422, "Recording too short");
            throw apiError(422, "Nothing was heard");
          }
          return {
            heard: turn.heard,
            reply: turn.reply,
            audioBase64: turn.audioBase64,
            audioMime: turn.audioMime,
          };
        },
      }),
    ),
  },
});
