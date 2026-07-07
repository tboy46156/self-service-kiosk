import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  advanceOrderStatus,
  fetchOrderWithLines,
  fetchTodaysOpenOrders,
  mapAdvanceErrorToDanish,
} from "@/lib/kds-data";

/**
 * Minimal fake of the Supabase query-builder chain (extends the pattern from
 * tests/unit/menu.test.ts with .neq, since fetchTodaysOpenOrders needs it).
 * Every chain method returns the same thenable object; an optional
 * `calls` recorder captures which filters were applied so tests can assert
 * on tenant/status scoping without a real client.
 */
function fakeTable(
  result: { data: unknown; error: unknown },
  calls?: { method: string; args: unknown[] }[]
) {
  const record = (method: string) =>
    (...args: unknown[]) => {
      calls?.push({ method, args });
      return chain;
    };
  const chain: Record<string, unknown> = {
    select: record("select"),
    eq: record("eq"),
    neq: record("neq"),
    order: record("order"),
    maybeSingle: () => Promise.resolve(result),
    then: (resolve: (value: typeof result) => unknown) =>
      Promise.resolve(result).then(resolve),
  };
  return chain;
}

function fakeClient(
  tables: Record<string, ReturnType<typeof fakeTable>>,
  rpc?: (...args: unknown[]) => Promise<unknown>
) {
  return {
    from: (table: string) => {
      const found = tables[table];
      if (!found) throw new Error(`no fake table registered for "${table}"`);
      return found;
    },
    rpc: rpc ?? (() => Promise.reject(new Error("rpc not mocked"))),
  } as unknown as SupabaseClient;
}

function rawOrder(overrides: Record<string, unknown> = {}) {
  return {
    id: "order-1",
    order_number: 5,
    type: "takeaway",
    status: "paid",
    created_at: "2026-07-07T10:00:00Z",
    order_items: [
      {
        id: "item-1",
        name_snapshot: { da: "Classic Burger", en: "Classic Burger" },
        quantity: 2,
        order_item_modifications: [
          { kind: "remove_ingredient", name_snapshot: { da: "Løg" }, price_delta_ore: 0 },
          { kind: "add_extra", name_snapshot: { da: "Bacon" }, price_delta_ore: 800 },
        ],
      },
    ],
    ...overrides,
  };
}

describe("fetchTodaysOpenOrders", () => {
  it("maps raw rows to KitchenOrder[], including lines and modifications", async () => {
    const client = fakeClient({
      orders: fakeTable({ data: [rawOrder()], error: null }),
    });

    const orders = await fetchTodaysOpenOrders(client, "r1");

    expect(orders).toHaveLength(1);
    expect(orders[0]).toMatchObject({
      id: "order-1",
      orderNumber: 5,
      type: "takeaway",
      status: "paid",
      createdAt: "2026-07-07T10:00:00Z",
    });
    expect(orders[0].lines).toHaveLength(1);
    expect(orders[0].lines[0]).toMatchObject({ nameDa: "Classic Burger", quantity: 2 });
    expect(orders[0].lines[0].modifications).toEqual([
      { kind: "remove_ingredient", nameDa: "Løg", priceDeltaOre: 0 },
      { kind: "add_extra", nameDa: "Bacon", priceDeltaOre: 800 },
    ]);
  });

  it("filters out a row with an unrecognized status (defense in depth)", async () => {
    const client = fakeClient({
      orders: fakeTable({ data: [rawOrder({ status: "pending_payment" })], error: null }),
    });

    expect(await fetchTodaysOpenOrders(client, "r1")).toEqual([]);
  });

  it("scopes the query by restaurant_id and excludes completed orders", async () => {
    const calls: { method: string; args: unknown[] }[] = [];
    const client = fakeClient({
      orders: fakeTable({ data: [], error: null }, calls),
    });

    await fetchTodaysOpenOrders(client, "r1");

    expect(calls).toContainEqual({ method: "eq", args: ["restaurant_id", "r1"] });
    expect(calls).toContainEqual({ method: "neq", args: ["status", "completed"] });
  });

  it("returns an empty array on a query error", async () => {
    const client = fakeClient({
      orders: fakeTable({ data: null, error: { message: "boom" } }),
    });

    expect(await fetchTodaysOpenOrders(client, "r1")).toEqual([]);
  });
});

describe("fetchOrderWithLines", () => {
  it("maps the single row to a KitchenOrder", async () => {
    const client = fakeClient({
      orders: fakeTable({ data: rawOrder({ id: "order-9" }), error: null }),
    });

    const order = await fetchOrderWithLines(client, "r1", "order-9");
    expect(order?.id).toBe("order-9");
  });

  it("returns null when no matching row is found", async () => {
    const client = fakeClient({ orders: fakeTable({ data: null, error: null }) });
    expect(await fetchOrderWithLines(client, "r1", "missing")).toBeNull();
  });
});

describe("advanceOrderStatus", () => {
  it("returns ok:true with the new status on success", async () => {
    const rpc = vi.fn().mockResolvedValue({ data: { order_id: "o1", status: "in_progress" }, error: null });
    const client = fakeClient({}, rpc);

    const result = await advanceOrderStatus(client, {
      orderId: "o1",
      restaurantId: "r1",
      fromStatus: "paid",
    });

    expect(result).toEqual({ ok: true, status: "in_progress" });
    expect(rpc).toHaveBeenCalledWith("advance_order_status", {
      p_order_id: "o1",
      p_restaurant_id: "r1",
      p_from_status: "paid",
    });
  });

  it("returns ok:false with the error message on rejection", async () => {
    const rpc = vi.fn().mockResolvedValue({ data: null, error: { message: "stale_order_status" } });
    const client = fakeClient({}, rpc);

    const result = await advanceOrderStatus(client, {
      orderId: "o1",
      restaurantId: "r1",
      fromStatus: "paid",
    });

    expect(result).toEqual({ ok: false, errorMessage: "stale_order_status" });
  });
});

describe("mapAdvanceErrorToDanish", () => {
  it("maps every known error code to a Danish message", () => {
    expect(mapAdvanceErrorToDanish("invalid_transition")).toMatch(/ugyldig/i);
    expect(mapAdvanceErrorToDanish("order_not_found")).toMatch(/fundet/i);
    expect(mapAdvanceErrorToDanish("order_wrong_restaurant")).toMatch(/restaurant/i);
    expect(mapAdvanceErrorToDanish("stale_order_status")).toMatch(/opdateret/i);
  });

  it("falls back to a generic Danish message for unknown/null input", () => {
    expect(mapAdvanceErrorToDanish(null)).toMatch(/fejl/i);
    expect(mapAdvanceErrorToDanish(undefined)).toMatch(/fejl/i);
    expect(mapAdvanceErrorToDanish("something_else")).toMatch(/fejl/i);
  });
});
