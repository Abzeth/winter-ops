import { createFileRoute } from "@tanstack/react-router";

import { apiError, apiHandlers, apiPost } from "@/lib/api-route";
import { WatchTripInput, WatchTripOutput } from "@/lib/api-schemas/trips";

export const Route = createFileRoute("/api/public/trip-watch")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "watchTrip",
        summary:
          "Keep the chosen demo trip in the account and return its status, legs and ranked backups.",
        input: WatchTripInput,
        output: WatchTripOutput,
        handler: async ({ input, userId }) => {
          const { watchTrip } = await import("@/lib/trip-screens.server");
          const watched = await watchTrip(userId, input);
          if (!watched) throw apiError(404, "Trip not found");
          return watched;
        },
      }),
    ),
  },
});
