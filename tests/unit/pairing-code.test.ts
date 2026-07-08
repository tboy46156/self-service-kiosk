import { describe, expect, it, vi } from "vitest";

// pairing-code.ts is a server-only module (it must never reach the client);
// stub the `server-only` guard so it can be imported under vitest's node env.
vi.mock("server-only", () => ({}));

import {
  generatePairingCode,
  hashPairingCode,
  PAIRING_CODE_TTL_MS,
} from "@/lib/devices/pairing-code";

describe("generatePairingCode", () => {
  it("always produces a zero-padded 6-digit string", () => {
    for (let i = 0; i < 500; i++) {
      const code = generatePairingCode();
      expect(code).toMatch(/^\d{6}$/);
    }
  });
});

describe("hashPairingCode", () => {
  it("is deterministic (same code -> same hash)", () => {
    expect(hashPairingCode("123456")).toBe(hashPairingCode("123456"));
  });

  it("differs for different codes", () => {
    expect(hashPairingCode("123456")).not.toBe(hashPairingCode("123457"));
  });

  it("never returns the plaintext code", () => {
    const hash = hashPairingCode("123456");
    expect(hash).not.toContain("123456");
    expect(hash).toHaveLength(64); // sha256 hex
  });
});

describe("PAIRING_CODE_TTL_MS", () => {
  it("is ten minutes", () => {
    expect(PAIRING_CODE_TTL_MS).toBe(10 * 60 * 1000);
  });
});
