import { describe, expect, it } from "vitest";

import { checkConnection } from "@/lib/connection";

const arrivesAt = "2026-12-20T10:00:00.000+05:30";

describe("connection rule", () => {
  it("is safe when the gap covers the time needed to change", () => {
    expect(checkConnection({ arrivesAt, departsAt: "2026-12-20T10:45:00.000+05:30" })).toEqual({
      verdict: "safe",
      gapMinutes: 45,
      changeMinutes: 20,
    });
  });

  it("is at risk when the gap is smaller than the time needed to change", () => {
    const check = checkConnection({ arrivesAt, departsAt: "2026-12-20T10:15:00.000+05:30" });
    expect(check.verdict).toBe("at_risk");
    expect(check.gapMinutes).toBe(15);
  });

  it("assumes 20 minutes to change, and a gap of exactly that is safe", () => {
    expect(checkConnection({ arrivesAt, departsAt: "2026-12-20T10:20:00.000+05:30" }).verdict).toBe(
      "safe",
    );
    expect(checkConnection({ arrivesAt, departsAt: "2026-12-20T10:19:00.000+05:30" }).verdict).toBe(
      "at_risk",
    );
  });

  it("uses the traveller's own change time when given", () => {
    const check = checkConnection({
      arrivesAt,
      departsAt: "2026-12-20T10:15:00.000+05:30",
      changeMinutes: 10,
    });
    expect(check.verdict).toBe("safe");
  });

  it("is broken when the next train leaves before the first arrives", () => {
    const check = checkConnection({ arrivesAt, departsAt: "2026-12-20T09:50:00.000+05:30" });
    expect(check.verdict).toBe("broken");
    expect(check.gapMinutes).toBe(-10);
  });

  it("is cancelled when a leg is cancelled, whatever the times", () => {
    const check = checkConnection({
      arrivesAt,
      departsAt: "2026-12-20T12:00:00.000+05:30",
      cancelled: true,
    });
    expect(check).toEqual({ verdict: "cancelled", gapMinutes: null, changeMinutes: 20 });
  });
});
