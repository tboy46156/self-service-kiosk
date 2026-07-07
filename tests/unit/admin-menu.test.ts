import { describe, expect, it } from "vitest";
import {
  computeSortOrderMove,
  formatOreAsKrInput,
  parseCategoryInput,
  parseCheckbox,
  parseIngredientInput,
  parseItemInput,
  parseKrToOre,
  parseOptionGroupInput,
  parseOptionInput,
  soldOutButtonLabel,
  soldOutStatusLabel,
  toggleActiveState,
} from "@/lib/admin-menu";

describe("parseKrToOre", () => {
  it("parses a comma-decimal kr string", () => {
    expect(parseKrToOre("49,50")).toBe(4950);
  });

  it("parses a dot-decimal kr string", () => {
    expect(parseKrToOre("49.50")).toBe(4950);
  });

  it("parses a whole-kroner string with no decimals", () => {
    expect(parseKrToOre("49")).toBe(4900);
  });

  it("parses zero", () => {
    expect(parseKrToOre("0")).toBe(0);
  });

  it("parses a single decimal digit", () => {
    expect(parseKrToOre("49,5")).toBe(4950);
  });

  it("rejects a negative amount", () => {
    expect(parseKrToOre("-5")).toBeNull();
  });

  it("rejects more than two decimal places", () => {
    expect(parseKrToOre("49,999")).toBeNull();
  });

  it("rejects non-numeric input", () => {
    expect(parseKrToOre("abc")).toBeNull();
  });

  it("rejects an empty string", () => {
    expect(parseKrToOre("")).toBeNull();
    expect(parseKrToOre("   ")).toBeNull();
  });

  it("tolerates surrounding whitespace", () => {
    expect(parseKrToOre("  49,50  ")).toBe(4950);
  });
});

describe("formatOreAsKrInput", () => {
  it("formats øre as a comma-decimal kr string", () => {
    expect(formatOreAsKrInput(4950)).toBe("49,50");
    expect(formatOreAsKrInput(4900)).toBe("49,00");
    expect(formatOreAsKrInput(0)).toBe("0,00");
  });
});

describe("kr <-> øre round-trip", () => {
  it("round-trips comma-decimal amounts", () => {
    for (const ore of [0, 100, 4900, 4950, 8925, 12345]) {
      expect(parseKrToOre(formatOreAsKrInput(ore))).toBe(ore);
    }
  });
});

describe("sold-out toggle state", () => {
  it("flips active to inactive (På menuen -> Udsolgt)", () => {
    expect(toggleActiveState(true)).toBe(false);
  });

  it("flips inactive to active (Udsolgt -> På menuen)", () => {
    expect(toggleActiveState(false)).toBe(true);
  });

  it("labels the current status correctly", () => {
    expect(soldOutStatusLabel(true)).toBe("På menuen");
    expect(soldOutStatusLabel(false)).toBe("Udsolgt");
  });

  it("labels the toggle button by what it will DO, not the current state", () => {
    expect(soldOutButtonLabel(true)).toBe("Marker udsolgt");
    expect(soldOutButtonLabel(false)).toBe("Marker på menuen");
  });
});

describe("computeSortOrderMove", () => {
  const items = [
    { id: "a", sortOrder: 1 },
    { id: "b", sortOrder: 2 },
    { id: "c", sortOrder: 3 },
  ];

  it("swaps with the previous item when moving up", () => {
    const result = computeSortOrderMove(items, "b", "up");
    expect(result).toEqual([
      { id: "b", sortOrder: 1 },
      { id: "a", sortOrder: 2 },
    ]);
  });

  it("swaps with the next item when moving down", () => {
    const result = computeSortOrderMove(items, "b", "down");
    expect(result).toEqual([
      { id: "b", sortOrder: 3 },
      { id: "c", sortOrder: 2 },
    ]);
  });

  it("returns null when moving the first item up", () => {
    expect(computeSortOrderMove(items, "a", "up")).toBeNull();
  });

  it("returns null when moving the last item down", () => {
    expect(computeSortOrderMove(items, "c", "down")).toBeNull();
  });

  it("returns null for an unknown id", () => {
    expect(computeSortOrderMove(items, "missing", "up")).toBeNull();
  });
});

describe("parseCategoryInput", () => {
  it("accepts a valid category", () => {
    const result = parseCategoryInput({ nameDa: "Burgere", nameEn: "Burgers" });
    expect(result).toEqual({ ok: true, value: { nameDa: "Burgere", nameEn: "Burgers" } });
  });

  it("falls back the English name to the Danish name when blank", () => {
    const result = parseCategoryInput({ nameDa: "Burgere", nameEn: "  " });
    expect(result).toEqual({ ok: true, value: { nameDa: "Burgere", nameEn: "Burgere" } });
  });

  it("rejects a blank Danish name", () => {
    const result = parseCategoryInput({ nameDa: "   ", nameEn: "Burgers" });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toMatch(/Navn/);
  });
});

describe("parseItemInput", () => {
  const validRaw = {
    categoryId: "11111111-1111-4111-8111-111111111111",
    nameDa: "Trøffel Burger",
    nameEn: "Truffle Burger",
    descriptionDa: "Lækker.",
    descriptionEn: "",
    priceKr: "89,00",
    sortOrder: "5",
  };

  it("accepts a fully valid item", () => {
    const result = parseItemInput(validRaw);
    expect(result).toEqual({
      ok: true,
      value: {
        categoryId: validRaw.categoryId,
        nameDa: "Trøffel Burger",
        nameEn: "Truffle Burger",
        descriptionDa: "Lækker.",
        descriptionEn: "Lækker.",
        priceOre: 8900,
        sortOrder: 5,
      },
    });
  });

  it("rejects a missing/invalid category id", () => {
    const result = parseItemInput({ ...validRaw, categoryId: "" });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toMatch(/kategori/i);
  });

  it("rejects a blank Danish name", () => {
    const result = parseItemInput({ ...validRaw, nameDa: "" });
    expect(result.ok).toBe(false);
  });

  it("rejects an invalid price", () => {
    const result = parseItemInput({ ...validRaw, priceKr: "gratis" });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toMatch(/pris/i);
  });

  it("rejects a negative price", () => {
    const result = parseItemInput({ ...validRaw, priceKr: "-10" });
    expect(result.ok).toBe(false);
  });

  it("rejects a non-integer sort order", () => {
    const result = parseItemInput({ ...validRaw, sortOrder: "abc" });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toMatch(/[Ss]ortering/);
  });
});

describe("parseIngredientInput", () => {
  it("accepts a valid ingredient", () => {
    const result = parseIngredientInput({ nameDa: "Bacon", nameEn: "Bacon", extraPriceKr: "8,00" });
    expect(result).toEqual({
      ok: true,
      value: { nameDa: "Bacon", nameEn: "Bacon", extraPriceOre: 800 },
    });
  });

  it("rejects an invalid price", () => {
    const result = parseIngredientInput({ nameDa: "Bacon", nameEn: "", extraPriceKr: "x" });
    expect(result.ok).toBe(false);
  });
});

describe("parseCheckbox", () => {
  it("treats 'on' as checked", () => {
    expect(parseCheckbox("on")).toBe(true);
  });

  it("treats undefined as unchecked", () => {
    expect(parseCheckbox(undefined)).toBe(false);
  });
});

describe("parseOptionGroupInput", () => {
  it("accepts a valid required group", () => {
    const result = parseOptionGroupInput({ nameDa: "Sauce", nameEn: "", required: "on" });
    expect(result).toEqual({
      ok: true,
      value: { nameDa: "Sauce", nameEn: "Sauce", required: true },
    });
  });

  it("defaults required to false when the checkbox is unset", () => {
    const result = parseOptionGroupInput({ nameDa: "Sauce", nameEn: "", required: undefined });
    expect(result).toEqual({
      ok: true,
      value: { nameDa: "Sauce", nameEn: "Sauce", required: false },
    });
  });
});

describe("parseOptionInput", () => {
  it("accepts a valid option with a price delta", () => {
    const result = parseOptionInput({
      nameDa: "Large",
      nameEn: "",
      priceDeltaKr: "5,00",
      isDefault: undefined,
    });
    expect(result).toEqual({
      ok: true,
      value: { nameDa: "Large", nameEn: "Large", priceDeltaOre: 500, isDefault: false },
    });
  });

  it("rejects an invalid price delta", () => {
    const result = parseOptionInput({
      nameDa: "Large",
      nameEn: "",
      priceDeltaKr: "??",
      isDefault: "on",
    });
    expect(result.ok).toBe(false);
  });
});
