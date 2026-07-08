import { describe, expect, it } from "vitest";
import { buildSettingsPayload, parseSettingsInput, readWelcomeText } from "@/lib/admin-settings";

describe("parseSettingsInput", () => {
  it("accepts a valid name + welcome text", () => {
    const result = parseSettingsInput({ name: "Demo Burger", welcomeText: "Velkommen!" });
    expect(result).toEqual({ ok: true, value: { name: "Demo Burger", welcomeText: "Velkommen!" } });
  });

  it("trims whitespace on both fields", () => {
    const result = parseSettingsInput({ name: "  Demo Burger  ", welcomeText: "  Hej  " });
    expect(result).toEqual({ ok: true, value: { name: "Demo Burger", welcomeText: "Hej" } });
  });

  it("accepts an empty welcome text (no welcome message is valid)", () => {
    const result = parseSettingsInput({ name: "Demo Burger", welcomeText: "" });
    expect(result.ok).toBe(true);
  });

  it("rejects an empty name", () => {
    const result = parseSettingsInput({ name: "", welcomeText: "Hej" });
    expect(result).toEqual({ ok: false, error: "Indtast et navn." });
  });

  it("rejects a name that is only whitespace", () => {
    const result = parseSettingsInput({ name: "   ", welcomeText: "" });
    expect(result.ok).toBe(false);
  });

  it("rejects a welcome text longer than 280 characters", () => {
    const result = parseSettingsInput({ name: "Demo Burger", welcomeText: "x".repeat(281) });
    expect(result).toEqual({
      ok: false,
      error: "Velkomstteksten må højst være 280 tegn.",
    });
  });

  it("accepts exactly 280 characters", () => {
    const result = parseSettingsInput({ name: "Demo Burger", welcomeText: "x".repeat(280) });
    expect(result.ok).toBe(true);
  });
});

describe("readWelcomeText", () => {
  it("reads welcome_text out of a settings object", () => {
    expect(readWelcomeText({ welcome_text: "Hej!" })).toBe("Hej!");
  });

  it("returns an empty string when the key is missing", () => {
    expect(readWelcomeText({})).toBe("");
  });

  it("returns an empty string for null settings", () => {
    expect(readWelcomeText(null)).toBe("");
  });

  it("returns an empty string when welcome_text isn't a string", () => {
    expect(readWelcomeText({ welcome_text: 42 })).toBe("");
  });
});

describe("buildSettingsPayload", () => {
  it("sets welcome_text on an empty settings object", () => {
    expect(buildSettingsPayload({}, "Hej!")).toEqual({ welcome_text: "Hej!" });
  });

  it("merges onto existing settings keys instead of replacing them", () => {
    expect(buildSettingsPayload({ some_other_key: "keep me" }, "Hej!")).toEqual({
      some_other_key: "keep me",
      welcome_text: "Hej!",
    });
  });

  it("overwrites a pre-existing welcome_text", () => {
    expect(buildSettingsPayload({ welcome_text: "Old" }, "New")).toEqual({ welcome_text: "New" });
  });

  it("handles null/non-object existing settings gracefully", () => {
    expect(buildSettingsPayload(null, "Hej!")).toEqual({ welcome_text: "Hej!" });
  });
});
