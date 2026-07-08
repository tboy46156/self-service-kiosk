import { describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { fetchOrdersForDate } from "@/lib/admin-orders-data";

/**
 * Minimal fake of the Supabase query-builder chain (same pattern as
 * tests/unit/kds-data.test.ts, extended with .gte/.lt for the date-range
 * filter). Every chain method returns the same thenable object; `calls`
 * records every filter call so tests can assert on tenant/date scoping.
 */
function fakeTable(
  result: { data: unknown; error: unknown },
  calls?: { method: string; args: unknown[] }[]
) {
  const record =
    (method: string) =>
    (...args: unknown[]) => {
      calls?.push({ method, args });
      return chain;
    };
  const chain: Record<string, unknown> = {
    select: record("select"),
    eq: record("eq"),
    gte: record("gte"),
    lt: record("lt"),
    order: record("order"),
    then: (resolve: (value: typeof result) => unknown) => Promise.resolve(result).then(resolve),
  };
  return chain;
}

function fakeClient(tables: Record<string, ReturnType<typeof fakeTable>>) {
  return {
    from: (table: string) => {
      const found = tables[table];
      if (!found) throw new Error(`no fake table registered for "${table}"`);
      return found;
    },
  } as unknown as SupabaseClient;
}

function rawOrder(overrides: Record<string, unknown> = {}) {
  return {
    id: "order-1",
    order_number: 5,
    type: "takeaway",
    status: "paid",
    created_at: "2026-07-08T10:00:00Z",
    total_ore: 6900,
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

describe("fetchOrdersForDate", () => {
  it("maps raw rows to AdminOrder[], including snapshot lines and modifications", async () => {
    const client = fakeClient({ orders: fakeTable({ data: [rawOrder()], error: null }) });

    const orders = await fetchOrdersForDate(client, "r1", "2026-07-08");

    expect(orders).toEqual([
      {
        id: "order-1",
        orderNumber: 5,
        type: "takeaway",
        status: "paid",
        createdAt: "2026-07-08T10:00:00Z",
        totalOre: 6900,
        lines: [
          {
            id: "item-1",
            nameDa: "Classic Burger",
            quantity: 2,
            modifications: [
              { kind: "remove_ingredient", nameDa: "Løg", priceDeltaOre: 0 },
              { kind: "add_extra", nameDa: "Bacon", priceDeltaOre: 800 },
            ],
          },
        ],
      },
    ]);
  });

  it("scopes the query to the given restaurant and the Copenhagen calendar day", async () => {
    const calls: { method: string; args: unknown[] }[] = [];
    const client = fakeClient({ orders: fakeTable({ data: [], error: null }, calls) });

    await fetchOrdersForDate(client, "r1", "2026-07-08");

    expect(calls).toContainEqual({ method: "eq", args: ["restaurant_id", "r1"] });
    expect(calls).toContainEqual({ method: "gte", args: ["created_at", "2026-07-07T22:00:00.000Z"] });
    expect(calls).toContainEqual({ method: "lt", args: ["created_at", "2026-07-08T22:00:00.000Z"] });
    expect(calls).toContainEqual({ method: "order", args: ["created_at", { ascending: false }] });
  });

  it("includes all six statuses (wider than the kitchen board's four)", async () => {
    const client = fakeClient({
      orders: fakeTable({
        data: [
          rawOrder({ id: "a", status: "pending_payment" }),
          rawOrder({ id: "b", status: "cancelled" }),
        ],
        error: null,
      }),
    });

    const orders = await fetchOrdersForDate(client, "r1", "2026-07-08");
    expect(orders.map((o) => o.status)).toEqual(["pending_payment", "cancelled"]);
  });

  it("drops a row with an unrecognized status (defense in depth)", async () => {
    const client = fakeClient({
      orders: fakeTable({ data: [rawOrder({ status: "refunded" })], error: null }),
    });

    expect(await fetchOrdersForDate(client, "r1", "2026-07-08")).toEqual([]);
  });

  it("returns an empty array on a query error", async () => {
    const client = fakeClient({ orders: fakeTable({ data: null, error: { message: "boom" } }) });

    expect(await fetchOrdersForDate(client, "r1", "2026-07-08")).toEqual([]);
  });
});
