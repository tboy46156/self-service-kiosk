import { beforeEach, describe, expect, it } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { MenuCategory } from "@/lib/menu";
import { useCartStore } from "@/lib/cart-store";
import { MenuBrowser } from "@/app/kiosk/[slug]/menu/menu-browser";

const categories: MenuCategory[] = [
  {
    id: "cat-burgere",
    nameDa: "Burgere",
    sortOrder: 1,
    items: [
      { id: "item-classic", nameDa: "Classic Burger", priceOre: 6900, imageUrl: null, sortOrder: 1 },
      { id: "item-bacon", nameDa: "Bacon Cheeseburger", priceOre: 7900, imageUrl: null, sortOrder: 2 },
    ],
  },
  {
    id: "cat-sider",
    nameDa: "Sider",
    sortOrder: 2,
    items: [
      { id: "item-fries", nameDa: "Pommes Frites", priceOre: 3500, imageUrl: null, sortOrder: 1 },
    ],
  },
];

describe("MenuBrowser", () => {
  beforeEach(() => {
    useCartStore.setState({ orderType: null, lines: [] });
  });

  it("shows the first category's items by default, formatted as da-DK kroner", () => {
    render(<MenuBrowser slug="demo-burger" categories={categories} />);

    expect(screen.getByText("Classic Burger")).toBeInTheDocument();
    expect(screen.getByText("Bacon Cheeseburger")).toBeInTheDocument();
    expect(screen.getByText("69,00 kr.")).toBeInTheDocument();
    // Sider items are not shown until that category is selected.
    expect(screen.queryByText("Pommes Frites")).not.toBeInTheDocument();
  });

  it("switches the grid when a different category is selected", async () => {
    const user = userEvent.setup();
    render(<MenuBrowser slug="demo-burger" categories={categories} />);

    await user.click(screen.getByRole("button", { name: "Sider" }));

    expect(screen.getByText("Pommes Frites")).toBeInTheDocument();
    expect(screen.queryByText("Classic Burger")).not.toBeInTheDocument();
  });

  it("links each item to its detail page under the restaurant slug", () => {
    render(<MenuBrowser slug="demo-burger" categories={categories} />);

    const link = screen.getByRole("link", { name: /Classic Burger/ });
    expect(link).toHaveAttribute("href", "/kiosk/demo-burger/item/item-classic");
  });

  it("reflects the current cart count in the badge", () => {
    useCartStore.setState({
      orderType: "dine_in",
      lines: [
        {
          lineId: "l1",
          itemId: "item-classic",
          nameDa: "Classic Burger",
          unitPriceØre: 6900,
          quantity: 2,
          removedIngredientIds: [],
          extraIngredientIds: [],
          optionIds: [],
          modifierSummaryDa: "",
        },
      ],
    });

    render(<MenuBrowser slug="demo-burger" categories={categories} />);

    expect(within(screen.getByTestId("cart-badge")).getByText(/2/)).toBeInTheDocument();
  });

  it("links the cart badge to the basket screen for this restaurant", () => {
    render(<MenuBrowser slug="demo-burger" categories={categories} />);

    expect(screen.getByTestId("cart-badge")).toHaveAttribute(
      "href",
      "/kiosk/demo-burger/kurv"
    );
  });

  it("renders no item links when there are no categories at all", () => {
    render(<MenuBrowser slug="demo-burger" categories={[]} />);
    // The cart badge is itself a link (to the basket) — only it should remain.
    const links = screen.getAllByRole("link");
    expect(links).toHaveLength(1);
    expect(links[0]).toHaveAttribute("data-testid", "cart-badge");
  });
});
