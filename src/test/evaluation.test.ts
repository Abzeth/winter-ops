import { describe, expect, it } from "vitest";

import { actualOutcome, dueForOutcome, evaluationStats, type CheckLog } from "@/lib/evaluation";

const log = (over: Partial<CheckLog>): CheckLog => ({
  id: "CHECK#1",
  checkedAt: "2026-12-29T06:00:00.000Z",
  arrivingTrain: "12637",
  departingTrain: "12635",
  station: "TPJ",
  changeMinutes: 20,
  predicted: "safe",
  predictedGap: 40,
  outcome: "pending",
  attempts: 0,
  ...over,
});
const known = (predicted: CheckLog["predicted"], actual: CheckLog["predicted"]) =>
  log({ predicted, actual, outcome: "known" });

describe("what really happened", () => {
  it("applies the connection rule to the real arrival and departure times", () => {
    const at = (arrivedAt: string) =>
      actualOutcome({
        changeMinutes: 20,
        cancelled: false,
        arrivedAt,
        departedAt: "2026-12-29T03:00:00.000+05:30",
      });
    expect(at("2026-12-29T02:30:00.000+05:30")).toEqual({ verdict: "safe", gapMinutes: 30 });
    expect(at("2026-12-29T02:50:00.000+05:30")).toEqual({ verdict: "at_risk", gapMinutes: 10 });
    expect(at("2026-12-29T03:05:00.000+05:30")).toEqual({ verdict: "broken", gapMinutes: -5 });
  });

  it("is not known until both trains have a real time, unless one was cancelled", () => {
    expect(
      actualOutcome({ changeMinutes: 20, cancelled: false, arrivedAt: "2026-12-29T02:30:00+05:30" }),
    ).toBeNull();
    expect(actualOutcome({ changeMinutes: 20, cancelled: true })).toEqual({
      verdict: "cancelled",
      gapMinutes: null,
    });
  });

  it("is asked for half an hour after both trains were expected, and at most once an hour", () => {
    const pending = log({ expectedArrival: "2026-12-29 12:00", expectedDeparture: "2026-12-29 12:40" });
    const ist = (time: string) => Date.parse(`2026-12-29T${time}:00+05:30`);
    expect(dueForOutcome(pending, ist("13:09"))).toBe(false);
    expect(dueForOutcome(pending, ist("13:10"))).toBe(true);
    expect(
      dueForOutcome({ ...pending, lastTriedAt: new Date(ist("13:10")).toISOString() }, ist("14:00")),
    ).toBe(false);
    expect(dueForOutcome({ ...pending, outcome: "known" }, ist("15:00"))).toBe(false);
  });
});

describe("evaluation percentages", () => {
  it("gives accuracy, the share of missed connections caught and the false-alarm rate", () => {
    const stats = evaluationStats([
      known("safe", "safe"),
      known("safe", "safe"),
      known("at_risk", "safe"), // false alarm
      known("at_risk", "broken"), // caught, but not the exact verdict
      known("broken", "broken"), // caught
      known("safe", "at_risk"), // missed without a warning
      log({ predicted: "broken" }), // still pending: not counted
      log({ predicted: "broken", outcome: "unknown" }),
    ]);
    expect(stats.accuracy).toBe(50); // 3 of 6
    expect(stats.missedCaught).toBe(66.7); // 2 of 3
    expect(stats.falseAlarmRate).toBe(33.3); // 1 of 3
    expect(stats).toMatchObject({ total: 8, known: 6, pending: 1, unknown: 1 });
    expect(stats.counts.at_risk.broken).toBe(1);
  });

  it("shows no percentage when there is nothing to divide by", () => {
    const stats = evaluationStats([log({}), known("safe", "safe")]);
    expect(stats.accuracy).toBe(100);
    expect(stats.missedCaught).toBeNull();
    expect(stats.falseAlarmRate).toBe(0);
    expect(evaluationStats([]).accuracy).toBeNull();
  });
});
