import { createFileRoute } from "@tanstack/react-router";

import { apiHandlers, apiPost } from "@/lib/api-route";
import { CheckLiveTrainsInput, CheckLiveTrainsOutput } from "@/lib/api-schemas/trips";

export const Route = createFileRoute("/api/public/live-check")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "checkLiveTrains",
        summary:
          "Check from live RailCore data whether a change between two real trains works, and read the result aloud.",
        input: CheckLiveTrainsInput,
        output: CheckLiveTrainsOutput,
        handler: async ({ input, userId }) => {
          const { liveTrainCheck } = await import("@/lib/trip-screens.server");
          return liveTrainCheck(input, userId);
        },
      }),
    ),
  },
});
