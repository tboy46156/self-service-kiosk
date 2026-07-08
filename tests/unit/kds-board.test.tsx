import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { SupabaseClient } from "@supabase/supabase-js";
import { KdsBoard } from "@/app/kds/[slug]/kds-board";
import type { KitchenOrder } from "@/lib/kds";

const fetchTodaysOpenOrders = vi.fn();
const fetchOrderWithLines = vi.fn();
const advanceOrderStatus = vi.fn();

vi.mock("@/lib/kds-data", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/kds-data")>();
  return {
    ...actual, // keep the real isKitchenOrderStatus guard
    fetchTodaysOpenOrders: (...args: unknown[]) => fetchTodaysOpenOrders(...args),
    fetchOrderWithLines: (...args: unknown[]) => fetchOrderWithLines(...args),
    advanceOrderStatus: (...args: unknown[]) => advanceOrderStatus(...args),
  };
});

// Minimal fake realtime channel: records every `.on(...)` registration and
// lets tests fire a postgres_changes payload through the captured callback,
// simulating a live INSERT/UPDATE event without a real socket.
type Handler = { event: string; filter: Record<string, unknown>; cb: (payload: unknown) => void };

function makeFakeChannel(registry: Handler[]) {
  const channel = {
    on: (_type: string, filterOpts: { event: string } & Record<string, unknown>, cb: (payload: unknown) => void) => {
      registry.push({ event: filterOpts.event, filter: filterOpts, cb });
      return channel;
    },
    subscribe: (statusCb?: (status: string) => void) => {
      statusCb?.("SUBSCRIBED");
      return channel;
    },
  };
  return channel;
}

let handlers: Handler[];
const removeChannel = vi.fn();
const channelFn = vi.fn();

// Task 11: the board now runs on a device-scoped client passed in as a prop
// (built by KdsDeviceGate via createDeviceClient), rather than importing the
// shared anon singleton. The test supplies this fake client directly.
const fakeClient = {
  channel: (...args: unknown[]) => channelFn(...args),
  removeChannel: (...args: unknown[]) => removeChannel(...args),
} as unknown as SupabaseClient;

function makeOrder(overrides: Partial<KitchenOrder> = {}): KitchenOrder {
  return {
    id: "order-1",
    orderNumber: 7,
    type: "takeaway",
    status: "paid",
    createdAt: new Date().toISOString(),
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

describe("KdsBoard", () => {
  beforeEach(() => {
    fetchTodaysOpenOrders.mockReset();
    fetchOrderWithLines.mockReset();
    advanceOrderStatus.mockReset();
    removeChannel.mockReset();
    handlers = [];
    channelFn.mockReset();
    channelFn.mockImplementation(() => makeFakeChannel(handlers));
    fetchTodaysOpenOrders.mockResolvedValue([]);
  });

  it("loads today's orders and renders them in the Nye column", async () => {
    fetchTodaysOpenOrders.mockResolvedValue([makeOrder()]);

    render(<KdsBoard restaurantId="r1" restaurantName="Demo Burger" client={fakeClient} />);

    await waitFor(() => expect(screen.getByTestId("column-nye")).toBeInTheDocument());
    expect(screen.getByText("#7")).toBeInTheDocument();
    expect(screen.getByText(/2× Classic Burger/)).toBeInTheDocument();
    expect(screen.getByText("ekstra Bacon")).toBeInTheDocument();
  });

  it("subscribes to postgres_changes filtered on this restaurant", async () => {
    render(<KdsBoard restaurantId="r1" restaurantName="Demo Burger" client={fakeClient} />);

    await waitFor(() => expect(channelFn).toHaveBeenCalledWith("kds-orders-r1"));
    expect(handlers.map((h) => h.event)).toEqual(expect.arrayContaining(["INSERT", "UPDATE"]));
    for (const h of handlers) {
      expect(h.filter).toMatchObject({ schema: "public", table: "orders", filter: "restaurant_id=eq.r1" });
    }
  });

  it("tapping a Nye card optimistically advances it to I gang and calls the RPC", async () => {
    fetchTodaysOpenOrders.mockResolvedValue([makeOrder({ status: "paid" })]);
    advanceOrderStatus.mockResolvedValue({ ok: true, status: "in_progress" });
    const user = userEvent.setup();

    render(<KdsBoard restaurantId="r1" restaurantName="Demo Burger" client={fakeClient} />);
    await waitFor(() => expect(screen.getByTestId("column-nye")).toHaveTextContent("#7"));

    await user.click(screen.getByTestId("order-card"));

    await waitFor(() => expect(screen.getByTestId("column-i-gang")).toHaveTextContent("#7"));
    expect(screen.getByTestId("column-nye")).not.toHaveTextContent("#7");
    expect(advanceOrderStatus).toHaveBeenCalledWith(expect.anything(), {
      orderId: "order-1",
      restaurantId: "r1",
      fromStatus: "paid",
    });
  });

  it("tapping a Klar card removes it from the board (advances to completed)", async () => {
    fetchTodaysOpenOrders.mockResolvedValue([makeOrder({ status: "ready" })]);
    advanceOrderStatus.mockResolvedValue({ ok: true, status: "completed" });
    const user = userEvent.setup();

    render(<KdsBoard restaurantId="r1" restaurantName="Demo Burger" client={fakeClient} />);
    await waitFor(() => expect(screen.getByTestId("column-klar")).toHaveTextContent("#7"));

    await user.click(screen.getByTestId("order-card"));

    await waitFor(() => expect(screen.queryByText("#7")).not.toBeInTheDocument());
  });

  it("on RPC rejection, refetches the whole board to reconcile", async () => {
    fetchTodaysOpenOrders.mockResolvedValueOnce([makeOrder({ status: "paid" })]);
    advanceOrderStatus.mockResolvedValue({ ok: false, errorMessage: "stale_order_status" });
    const reconciled = makeOrder({ status: "ready" }); // e.g. another tablet already advanced it
    fetchTodaysOpenOrders.mockResolvedValueOnce([reconciled]);
    const user = userEvent.setup();

    render(<KdsBoard restaurantId="r1" restaurantName="Demo Burger" client={fakeClient} />);
    await waitFor(() => expect(screen.getByTestId("column-nye")).toHaveTextContent("#7"));

    await user.click(screen.getByTestId("order-card"));

    await waitFor(() => expect(fetchTodaysOpenOrders).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.getByTestId("column-klar")).toHaveTextContent("#7"));
  });

  it("a realtime INSERT event fetches the full order and adds it to the board", async () => {
    render(<KdsBoard restaurantId="r1" restaurantName="Demo Burger" client={fakeClient} />);
    await waitFor(() => expect(handlers.length).toBeGreaterThan(0));

    const inserted = makeOrder({ id: "order-9", orderNumber: 9 });
    fetchOrderWithLines.mockResolvedValue(inserted);

    const insertHandler = handlers.find((h) => h.event === "INSERT")!;
    insertHandler.cb({ new: { id: "order-9" } });

    await waitFor(() => expect(screen.getByText("#9")).toBeInTheDocument());
    expect(fetchOrderWithLines).toHaveBeenCalledWith(expect.anything(), "r1", "order-9");
  });

  it("a realtime UPDATE event patches an already-loaded order's status without refetching lines", async () => {
    fetchTodaysOpenOrders.mockResolvedValue([makeOrder({ status: "paid" })]);
    render(<KdsBoard restaurantId="r1" restaurantName="Demo Burger" client={fakeClient} />);
    await waitFor(() => expect(screen.getByTestId("column-nye")).toHaveTextContent("#7"));

    const updateHandler = handlers.find((h) => h.event === "UPDATE")!;
    updateHandler.cb({ new: { id: "order-1", status: "in_progress" } });

    await waitFor(() => expect(screen.getByTestId("column-i-gang")).toHaveTextContent("#7"));
    expect(fetchOrderWithLines).not.toHaveBeenCalled();
  });

  it("shows the muted-until-tap indicator until the first pointer interaction", async () => {
    render(<KdsBoard restaurantId="r1" restaurantName="Demo Burger" client={fakeClient} />);
    await waitFor(() => expect(screen.getByTestId("audio-muted-indicator")).toBeInTheDocument());
  });

  it("removes its realtime channel on unmount", async () => {
    const { unmount } = render(<KdsBoard restaurantId="r1" restaurantName="Demo Burger" client={fakeClient} />);
    await waitFor(() => expect(channelFn).toHaveBeenCalled());

    unmount();

    expect(removeChannel).toHaveBeenCalledTimes(1);
  });

  // ---------------------------------------------------------------------
  // Task 12: visible reconnect banner. The refetch-on-reconnect BEHAVIOR
  // already existed (wasDisconnectedRef); this pins the newly-VISIBLE part.
  // ---------------------------------------------------------------------

  it("shows a reconnect banner when the realtime channel drops, and hides it again once reconnected", async () => {
    let statusCb: ((status: string) => void) | undefined;
    channelFn.mockImplementation(() => {
      const channel = {
        on: (
          _type: string,
          filterOpts: { event: string } & Record<string, unknown>,
          cb: (payload: unknown) => void
        ) => {
          handlers.push({ event: filterOpts.event, filter: filterOpts, cb });
          return channel;
        },
        subscribe: (cb?: (status: string) => void) => {
          statusCb = cb;
          cb?.("SUBSCRIBED");
          return channel;
        },
      };
      return channel;
    });

    render(<KdsBoard restaurantId="r1" restaurantName="Demo Burger" client={fakeClient} />);
    await waitFor(() => expect(channelFn).toHaveBeenCalled());

    expect(screen.queryByTestId("reconnect-banner")).not.toBeInTheDocument();

    statusCb?.("CHANNEL_ERROR");
    await waitFor(() => expect(screen.getByTestId("reconnect-banner")).toBeInTheDocument());

    statusCb?.("SUBSCRIBED");
    await waitFor(() =>
      expect(screen.queryByTestId("reconnect-banner")).not.toBeInTheDocument()
    );
  });
});
