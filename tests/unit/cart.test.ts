import { describe, expect, it } from "vitest";
import {
  buildModifierSummaryDa,
  computeLineTotalOre,
  computeUnitPriceOre,
  createCartLine,
  formatPriceOre,
} from "@/lib/cart";

describe("formatPriceOre", () => {
  it("formats øre as da-DK kroner with two decimals and trailing 'kr.'", () => {
    expect(formatPriceOre(4900)).toBe("49,00 kr.");
  });

  it("formats zero øre", () => {
    expect(formatPriceOre(0)).toBe("0,00 kr.");
  });

  it("formats non-round amounts", () => {
    expect(formatPriceOre(12345)).toBe("123,45 kr.");
  });
});

describe("computeUnitPriceOre", () => {
  it("is just the base price when there are no extras or options", () => {
    expect(computeUnitPriceOre({ basePriceOre: 6900 })).toBe(6900);
  });

  it("adds extra ingredient prices and option deltas to the base price", () => {
    expect(
      computeUnitPriceOre({
        basePriceOre: 6900,
        extraPricesOre: [800, 700],
        optionPriceDeltasOre: [0],
      })
    ).toBe(6900 + 800 + 700);
  });
});

describe("computeLineTotalOre", () => {
  it("multiplies unit price by quantity", () => {
    expect(computeLineTotalOre(8400, 3)).toBe(25200);
  });

  it("handles quantity of 1", () => {
    expect(computeLineTotalOre(8400, 1)).toBe(8400);
  });
});

describe("buildModifierSummaryDa", () => {
  it("builds the example summary from the brief", () => {
    expect(
      buildModifierSummaryDa({
        removedNames: ["løg"],
        extraNames: ["ost"],
        optionNames: ["stor"],
      })
    ).toBe("uden løg · ekstra ost · stor");
  });

  it("returns an empty string when nothing was customized", () => {
    expect(buildModifierSummaryDa({})).toBe("");
  });

  it("handles removals only", () => {
    expect(buildModifierSummaryDa({ removedNames: ["tomat", "løg"] })).toBe(
      "uden tomat · uden løg"
    );
  });
});

describe("createCartLine", () => {
  it("builds a CartLine with a correct unit price, ids and modifier summary", () => {
    const line = createCartLine({
      itemId: "item-1",
      nameDa: "Classic Burger",
      quantity: 2,
      basePriceOre: 6900,
      removed: [{ id: "ing-loeg", nameDa: "løg" }],
      extras: [{ id: "ing-cheddar", nameDa: "ost", extraPriceOre: 700 }],
      options: [{ id: "opt-large", nameDa: "stor", priceDeltaOre: 0 }],
    });

    expect(line.itemId).toBe("item-1");
    expect(line.nameDa).toBe("Classic Burger");
    expect(line.quantity).toBe(2);
    expect(line.unitPriceØre).toBe(6900 + 700 + 0);
    expect(line.removedIngredientIds).toEqual(["ing-loeg"]);
    expect(line.extraIngredientIds).toEqual(["ing-cheddar"]);
    expect(line.optionIds).toEqual(["opt-large"]);
    expect(line.modifierSummaryDa).toBe("uden løg · ekstra ost · stor");
    expect(typeof line.lineId).toBe("string");
    expect(line.lineId.length).toBeGreaterThan(0);
  });

  it("generates a different lineId on every call", () => {
    const build = () =>
      createCartLine({
        itemId: "item-1",
        nameDa: "Cola",
        quantity: 1,
        basePriceOre: 2500,
        removed: [],
        extras: [],
        options: [],
      });

    expect(build().lineId).not.toBe(build().lineId);
  });
});
