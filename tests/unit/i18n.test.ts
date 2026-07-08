import { describe, expect, it } from "vitest";
import { DEFAULT_LOCALE, isLocale, pickLocalized } from "@/lib/i18n";

describe("pickLocalized", () => {
  it("returns the Danish string when the locale is da", () => {
    expect(pickLocalized("Burgere", "Burgers", "da")).toBe("Burgere");
  });

  it("returns the English string when the locale is en and it's set", () => {
    expect(pickLocalized("Burgere", "Burgers", "en")).toBe("Burgers");
  });

  it("falls back to Danish when the locale is en but English is missing", () => {
    expect(pickLocalized("Burgere", undefined, "en")).toBe("Burgere");
  });

  it("falls back to Danish when the locale is en but English is null", () => {
    expect(pickLocalized("Burgere", null, "en")).toBe("Burgere");
  });

  it("falls back to Danish when the locale is en but English is blank/whitespace", () => {
    expect(pickLocalized("Burgere", "   ", "en")).toBe("Burgere");
  });
});

describe("isLocale", () => {
  it("accepts da and en", () => {
    expect(isLocale("da")).toBe(true);
    expect(isLocale("en")).toBe(true);
  });

  it("rejects anything else, including null/undefined", () => {
    expect(isLocale("fr")).toBe(false);
    expect(isLocale(null)).toBe(false);
    expect(isLocale(undefined)).toBe(false);
    expect(isLocale("")).toBe(false);
  });
});

describe("DEFAULT_LOCALE", () => {
  it("is Danish (kiosk default per the brief)", () => {
    expect(DEFAULT_LOCALE).toBe("da");
  });
});
