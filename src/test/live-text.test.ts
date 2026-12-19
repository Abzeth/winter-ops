import { describe, expect, it } from "vitest";

import { liveAlertText, liveVerdictSentence, span } from "@/lib/live-text";

describe("live check wording", () => {
  it("says long waits in hours and minutes", () => {
    expect(span(918)).toBe("15 hours and 18 minutes");
    expect(span(12)).toBe("12 minutes");
    expect(span(60)).toBe("1 hour");
  });

  it("reads out the delay, times, platforms and verdict", () => {
    const text = liveAlertText({
      verdict: "at_risk",
      gapMinutes: 12,
      changeMinutes: 20,
      station: "Tiruchchirappalli Junction",
      expectedArrival: "2026-12-20 02:51",
      arrivalPlatform: "4",
      expectedDeparture: "2026-12-20 03:03",
      arriving: { number: "12637", name: "Pandian SF Express", lateByMinutes: 17 },
      departing: { number: "12635", name: "Vaigai SF Express" },
    });
    expect(text).toBe(
      "The Pandian SF Express is running 17 minutes late. It is expected at Tiruchchirappalli Junction at 02:51, on platform 4. The Vaigai SF Express leaves at 03:03. Your change is at risk. You will have only 12 minutes, and you need 20 minutes.",
    );
  });

  it("says a missed connection plainly", () => {
    expect(liveVerdictSentence({ verdict: "broken", gapMinutes: -9 })).toBe(
      "You will miss this connection. The second train leaves 9 minutes before you arrive.",
    );
  });

  it("gives no times for a cancelled train", () => {
    expect(liveAlertText({ verdict: "cancelled", expectedArrival: "2026-12-20 02:51" })).toBe(
      "One of these trains is cancelled.",
    );
  });
});
