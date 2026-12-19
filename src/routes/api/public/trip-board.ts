import { createFileRoute } from "@tanstack/react-router";

import { apiGet, apiHandlers } from "@/lib/api-route";
import { TripBoardOutput } from "@/lib/api-schemas/trips";

export const Route = createFileRoute("/api/public/trip-board")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getTripBoard",
        summary: "The demo trips to pick from and the trip kept in the traveller's account.",
        output: TripBoardOutput,
        handler: async ({ userId }) => {
          const { tripBoard } = await import("@/lib/trip-screens.server");
          return tripBoard(userId);
        },
      }),
    ),
  },
});
