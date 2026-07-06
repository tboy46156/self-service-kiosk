import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ItemDetail } from "@/lib/menu";
import { useCartStore } from "@/lib/cart-store";
import { ItemDetailView } from "@/app/kiosk/[slug]/item/[itemId]/item-detail-view";

const push = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push }),
}));

const classicBurger: ItemDetail = {
  id: "item-classic",
  nameDa: "Classic Burger",
  descriptionDa: "Lækker burger med det hele.",
  priceOre: 6900,
  imageUrl: null,
  ingredients: [
    {
      id: "ing-loeg",
      nameDa: "Løg",
      defaultIncluded: true,
      removable: true,
      addableAsExtra: false,
      extraPriceOre: 0,
    },
    {
      id: "ing-tomat",
      nameDa: "Tomat",
      defaultIncluded: true,
      removable: false,
      addableAsExtra: false,
      extraPriceOre: 0,
    },
    {
      id: "ing-bacon",
      nameDa: "Bacon",
      defaultIncluded: false,
      removable: false,
      addableAsExtra: true,
      extraPriceOre: 800,
    },
  ],
  optionGroups: [
    {
      id: "group-sauce",
      nameDa: "Sauce",
      required: true,
      sortOrder: 1,
      options: [
        { id: "opt-dressing", nameDa: "Burgerdressing", priceDeltaOre: 0, isDefault: true, sortOrder: 1 },
        { id: "opt-bbq", nameDa: "BBQ", priceDeltaOre: 0, isDefault: false, sortOrder: 2 },
      ],
    },
    {
      id: "group-size",
      nameDa: "Størrelse",
      required: false,
      sortOrder: 2,
      options: [
        { id: "opt-large", nameDa: "Large", priceDeltaOre: 500, isDefault: false, sortOrder: 1 },
      ],
    },
  ],
};

describe("ItemDetailView", () => {
  beforeEach(() => {
    useCartStore.setState({ orderType: null, lines: [] });
    push.mockClear();
  });

  it("only renders a remove toggle for removable default ingredients", () => {
    render(<ItemDetailView slug="demo-burger" item={classicBurger} />);

    // Løg is removable -> exactly one "Fjern" toggle.
    expect(screen.getAllByRole("button", { name: "Fjern" })).toHaveLength(1);
    // Tomat is a default ingredient but not removable -> shown, no toggle.
    expect(screen.getByText("Tomat")).toBeInTheDocument();
    // Bacon is a paid extra, not a default ingredient at all -> checkbox, not a "Fjern" button.
    expect(screen.getByRole("checkbox", { name: /Bacon/ })).toBeInTheDocument();
  });

  it("preselects the default option in a required group and offers no way to deselect it", () => {
    render(<ItemDetailView slug="demo-burger" item={classicBurger} />);

    expect(screen.getByRole("radio", { name: /Burgerdressing/ })).toBeChecked();
    // Only the optional "Størrelse" group may offer an "Ingen" (none) choice.
    expect(screen.getAllByRole("radio", { name: "Ingen" })).toHaveLength(1);
  });

  it("leaves an optional group unselected by default", () => {
    render(<ItemDetailView slug="demo-burger" item={classicBurger} />);

    expect(screen.getByRole("radio", { name: "Large (+ 5,00 kr.)" })).not.toBeChecked();
    expect(screen.getByRole("radio", { name: "Ingen" })).toBeChecked();
  });

  it("increases and clamps the quantity stepper", async () => {
    const user = userEvent.setup();
    render(<ItemDetailView slug="demo-burger" item={classicBurger} />);

    expect(screen.getByTestId("quantity")).toHaveTextContent("1");
    await user.click(screen.getByRole("button", { name: "Færre" }));
    expect(screen.getByTestId("quantity")).toHaveTextContent("1"); // clamped at 1

    await user.click(screen.getByRole("button", { name: "Flere" }));
    await user.click(screen.getByRole("button", { name: "Flere" }));
    expect(screen.getByTestId("quantity")).toHaveTextContent("3");
    expect(screen.getByTestId("line-total")).toHaveTextContent("207,00 kr."); // 69 kr * 3
  });

  it("adds a correct CartLine to the cart store and returns to the menu", async () => {
    const user = userEvent.setup();
    render(<ItemDetailView slug="demo-burger" item={classicBurger} />);

    await user.click(screen.getByRole("button", { name: "Fjern" })); // remove Løg
    await user.click(screen.getByRole("checkbox", { name: /Bacon/ })); // add Bacon extra
    await user.click(screen.getByRole("radio", { name: /BBQ/ })); // switch sauce from default

    await user.click(screen.getByRole("button", { name: "Tilføj til kurv" }));

    const { lines } = useCartStore.getState();
    expect(lines).toHaveLength(1);
    const [line] = lines;

    expect(line.itemId).toBe("item-classic");
    expect(line.nameDa).toBe("Classic Burger");
    expect(line.quantity).toBe(1);
    expect(line.removedIngredientIds).toEqual(["ing-loeg"]);
    expect(line.extraIngredientIds).toEqual(["ing-bacon"]);
    expect(line.optionIds).toEqual(["opt-bbq"]);
    expect(line.unitPriceØre).toBe(6900 + 800);
    expect(line.modifierSummaryDa).toBe("uden Løg · ekstra Bacon · BBQ");

    expect(push).toHaveBeenCalledWith("/kiosk/demo-burger/menu");
  });
});
