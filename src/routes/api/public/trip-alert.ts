import { createFileRoute } from "@tanstack/react-router";

import { apiError, apiHandlers, apiPost } from "@/lib/api-route";
import { SpeakTripAlertInput, SpokenOutput } from "@/lib/api-schemas/trips";

export const Route = createFileRoute("/api/public/trip-alert")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "speakTripAlert",
        summary: "The demo trip's alert, as text and speech in the chosen language.",
        input: SpeakTripAlertInput,
        output: SpokenOutput,
        handler: async ({ input }) => {
          const [{ makeSpokenAlert }, { findTrip }] = await Promise.all([
            import("@/lib/alerts.server"),
            import("@/lib/trips"),
          ]);
          if (!findTrip(input.tripId)) throw apiError(404, "Trip not found");
          return makeSpokenAlert(input);
        },
      }),
    ),
  },
});
