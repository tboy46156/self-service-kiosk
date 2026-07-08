import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { OrdersBoard } from "@/app/admin/(protected)/ordrer/orders-board";
import type { AdminOrder } from "@/lib/admin-orders";

const fetchOrdersForDate = vi.fn();

vi.mock("@/lib/admin-orders-data", () => ({
  fetchOrdersForDate: (...args: unknown[]) => fetchOrdersForDate(...args),
}));

vi.mock("@/lib/supabase/browser", () => ({
  createClient: () => ({}),
}));

beforeEach(() => {
  fetchOrdersForDate.mockReset();
});

function makeOrder(overrides: Partial<AdminOrder> = {}): AdminOrder {
  return {
    id: "order-1",
    orderNumber: 7,
    type: "takeaway",
    status: "paid",
    createdAt: "2026-07-08T10:00:00.000Z",
    totalOre: 6900,
    lines: [
      {
        id: "line-1",
        nameDa: "Classic Burger",
        quantity: 2,
        modifications: [{ kind: "add_extra", nameDa: "Bacon", priceDeltaOre: 800 }],
      },
    ],
    ...overrides,
  };
}

describe("OrdersBoard", () => {
  it("renders order rows: number, time, type, status badge, total", async () => {
    fetchOrdersForDate.mockResolvedValue([makeOrder()]);

    render(<OrdersBoard restaurantId="r1" />);

    await waitFor(() => expect(screen.getByText("#7")).toBeInTheDocument());
    const row = within(screen.getByText("#7").closest("li")!);
    expect(row.getByText("Tag med")).toBeInTheDocument();
    // "Betalt" also appears as a <option> in the status filter — scope to
    // the row so this asserts the badge specifically.
    expect(row.getByText("Betalt")).toBeInTheDocument();
    expect(row.getByText("69,00 kr.")).toBeInTheDocument();
  });

  it("expands a row to show lines from snapshots, including modifications", async () => {
    fetchOrdersForDate.mockResolvedValue([makeOrder()]);
    const user = userEvent.setup();

    render(<OrdersBoard restaurantId="r1" />);
    await waitFor(() => expect(screen.getByText("#7")).toBeInTheDocument());

    expect(screen.queryByText(/Classic Burger/)).not.toBeInTheDocument();

    await user.click(screen.getByText("#7"));

    expect(screen.getByText("2× Classic Burger")).toBeInTheDocument();
    expect(screen.getByText("ekstra Bacon")).toBeInTheDocument();
  });

  it("filters by status", async () => {
    fetchOrdersForDate.mockResolvedValue([
      makeOrder({ id: "a", orderNumber: 1, status: "paid" }),
      makeOrder({ id: "b", orderNumber: 2, status: "completed" }),
    ]);
    const user = userEvent.setup();

    render(<OrdersBoard restaurantId="r1" />);
    await waitFor(() => expect(screen.getByText("#1")).toBeInTheDocument());
    expect(screen.getByText("#2")).toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText("Status"), "Betalt");

    expect(screen.getByText("#1")).toBeInTheDocument();
    expect(screen.queryByText("#2")).not.toBeInTheDocument();
  });

  it("defaults the date filter to today and requests that date's orders", async () => {
    fetchOrdersForDate.mockResolvedValue([]);

    render(<OrdersBoard restaurantId="r1" />);

    await waitFor(() => expect(fetchOrdersForDate).toHaveBeenCalled());
    const [, restaurantId, dateArg] = fetchOrdersForDate.mock.calls[0];
    expect(restaurantId).toBe("r1");
    expect(dateArg).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("refetches when the refresh button is clicked", async () => {
    fetchOrdersForDate.mockResolvedValue([]);
    const user = userEvent.setup();

    render(<OrdersBoard restaurantId="r1" />);
    // Wait for the initial load to fully finish (button re-enabled and
    // showing its idle label) before clicking — otherwise the click can
    // race the still-disabled "Opdater …" state and be a no-op.
    await screen.findByRole("button", { name: "Opdater" });
    expect(fetchOrdersForDate).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole("button", { name: "Opdater" }));

    await waitFor(() => expect(fetchOrdersForDate).toHaveBeenCalledTimes(2));
  });

  it("shows an empty state when there are no orders for the date/status", async () => {
    fetchOrdersForDate.mockResolvedValue([]);

    render(<OrdersBoard restaurantId="r1" />);

    await waitFor(() =>
      expect(screen.getByText("Ingen ordrer for den valgte dato/status.")).toBeInTheDocument()
    );
  });
});
