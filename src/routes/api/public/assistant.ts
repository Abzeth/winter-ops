import { createFileRoute } from "@tanstack/react-router";

import { apiError, apiHandlers, apiPost } from "@/lib/api-route";
import { AskAssistantInput, AskAssistantOutput } from "@/lib/api-schemas/assistant";

export const Route = createFileRoute("/api/public/assistant")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "askAssistant",
        summary: "Hear the traveller (recording or typed text) and answer in their language, as text and speech.",
        input: AskAssistantInput,
        output: AskAssistantOutput,
        handler: async ({ input, userId }) => {
          const { base64ToBytes, bytesToBase64, listen, speak, think } = await import("@/lib/assistant.server");

          let heard = input.text ?? "";
          if (input.audioBase64) {
            let audio: Uint8Array<ArrayBuffer>;
            try {
              audio = base64ToBytes(input.audioBase64);
            } catch {
              throw apiError(400, "Recording could not be read");
            }
            if (audio.length < 1024) throw apiError(422, "Recording too short");
            heard = await listen(audio, input.audioMime ?? "audio/m4a", input.language);
            if (!heard) throw apiError(422, "Nothing was heard");
          }

          const reply = await think(input.language, input.history, heard, userId);
          if (!reply) throw new Error("assistant returned an empty reply");

          const speech = await speak(reply, input.language);
          return {
            heard,
            reply,
            audioBase64: speech ? bytesToBase64(speech.bytes) : null,
            audioMime: speech?.mime ?? "audio/wav",
          };
        },
      }),
    ),
  },
});
