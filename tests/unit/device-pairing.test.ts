import { describe, expect, it } from "vitest";
import { isValidPairingCode, sanitizePairingCodeInput } from "@/lib/device-pairing";

describe("isValidPairingCode", () => {
  it("accepts exactly six digits", () => {
    expect(isValidPairingCode("123456")).toBe(true);
    expect(isValidPairingCode("000000")).toBe(true);
  });

  it("rejects wrong length or non-digits", () => {
    expect(isValidPairingCode("12345")).toBe(false);
    expect(isValidPairingCode("1234567")).toBe(false);
    expect(isValidPairingCode("12a456")).toBe(false);
    expect(isValidPairingCode("")).toBe(false);
    expect(isValidPairingCode("12 456")).toBe(false);
  });
});

describe("sanitizePairingCodeInput", () => {
  it("strips non-digits and clamps to six characters", () => {
    expect(sanitizePairingCodeInput("12-34-56")).toBe("123456");
    expect(sanitizePairingCodeInput("abc123456789")).toBe("123456");
    expect(sanitizePairingCodeInput("  9 8 7 ")).toBe("987");
  });

  it("returns an empty string when there are no digits", () => {
    expect(sanitizePairingCodeInput("abcdef")).toBe("");
  });
});
