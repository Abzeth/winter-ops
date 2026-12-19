import { describe, expect, it } from "vitest";

import { planEmailAlert } from "@/lib/trip-check";

const base = { tripId: "chennai-madurai", delayMinutes: 0, cancelled: false, changeMinutes: 20 };

describe("scheduled trip check", () => {
  it("sends nothing while the connection is safe", () => {
    expect(planEmailAlert(base)).toBeNull();
  });

  it("emails an amber alert with ranked backups, labelled as demo data", () => {
    const alert = planEmailAlert({ ...base, delayMinutes: 25 });
    expect(alert?.subject).toContain("AMBER");
    expect(alert?.message).toContain("DEMO DATA");
    expect(alert?.message).toContain("Backups, best first:");
  });

  it("does not email the same delay twice", () => {
    const first = planEmailAlert({ ...base, delayMinutes: 25 });
    expect(planEmailAlert({ ...base, delayMinutes: 25, lastEmailedState: first?.key })).toBeNull();
  });

  it("emails again when the state changes", () => {
    const first = planEmailAlert({ ...base, delayMinutes: 25 });
    const next = planEmailAlert({ ...base, cancelled: true, lastEmailedState: first?.key });
    expect(next?.subject).toContain("RED");
  });

  it("ignores an unknown trip", () => {
    expect(planEmailAlert({ tripId: "nope" })).toBeNull();
  });
});
