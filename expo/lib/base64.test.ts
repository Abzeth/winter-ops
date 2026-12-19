import { expect, test } from "bun:test";

import { base64ToBytes, bytesToBase64 } from "./base64";

test("round-trips bytes of every length remainder", () => {
  for (const n of [0, 1, 2, 3, 4, 5, 1000, 30001]) {
    const bytes = new Uint8Array(n).map((_, i) => (i * 37 + 11) % 256);
    const encoded = bytesToBase64(bytes);
    expect(encoded).toBe(Buffer.from(bytes).toString("base64"));
    expect(Array.from(base64ToBytes(encoded))).toEqual(Array.from(bytes));
  }
});
