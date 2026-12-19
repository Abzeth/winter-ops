import { describe, expect, it } from "vitest";

import { alertKey, findTrip, rankBackups, tripStatus, type DemoTrip } from "@/lib/trips";

const trip = findTrip("chennai-madurai") as DemoTrip;
const onTime = { delayMinutes: 0, cancelled: false };

describe("buffer status", () => {
  it("is green while there is enough time to change", () => {
    expect(tripStatus(trip, onTime).colour).toBe("green");
  });

  it("turns amber when leg 1 is delayed by 25 minutes", () => {
    const status = tripStatus(trip, { delayMinutes: 25, cancelled: false });
    expect(status.colour).toBe("amber");
    expect(status.gapMinutes).toBe(10);
  });

  it("turns red when the delay makes the traveller miss leg 2", () => {
    expect(tripStatus(trip, { delayMinutes: 50, cancelled: false }).colour).toBe("red");
  });

  it("turns red when leg 1 is cancelled", () => {
    const status = tripStatus(trip, { delayMinutes: 0, cancelled: true });
    expect(status.colour).toBe("red");
    expect(status.verdict).toBe("cancelled");
  });
});

describe("backup ranking", () => {
  it("offers no backups while the connection is safe", () => {
    expect(rankBackups(trip, onTime)).toEqual([]);
  });

  it("ranks by how late the traveller arrives, counting every ten rupees as a minute", () => {
    const ranked = rankBackups(trip, { delayMinutes: 25, cancelled: false });
    expect(ranked.map((r) => r.backup.id)).toEqual(["cm-2-bus", "cm-2-train", "cm-2-cab"]);
  });

  it("leaves out backups that depart before the traveller can reach them", () => {
    // Arrives 12:00, ready 12:20: the 12:10 bus is gone.
    const ranked = rankBackups(trip, { delayMinutes: 50, cancelled: false });
    expect(ranked.map((r) => r.backup.id)).not.toContain("cm-2-bus");
  });

  it("replaces leg 1 when it is cancelled and prefers a backup that keeps leg 2", () => {
    const pune = findTrip("mumbai-kolhapur") as DemoTrip;
    const ranked = rankBackups(pune, { delayMinutes: 0, cancelled: true });
    expect(ranked.every((r) => r.leg === 1)).toBe(true);
    expect(ranked[0]?.keepsConnection).toBe(true);
  });
});

describe("alert state", () => {
  it("is the same for the same delay, so it is announced once", () => {
    const sim = { delayMinutes: 25, cancelled: false };
    expect(alertKey(trip, sim, 20)).toBe(alertKey(trip, { ...sim }, 20));
  });

  it("changes when the delay grows", () => {
    expect(alertKey(trip, { delayMinutes: 25, cancelled: false }, 20)).not.toBe(
      alertKey(trip, { delayMinutes: 50, cancelled: false }, 20),
    );
  });
});
