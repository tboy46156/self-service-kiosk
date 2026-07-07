import { describe, expect, it } from "vitest";
import {
  applyKitchenOrderEvent,
  COLUMN_LABEL_DA,
  formatOrderAge,
  formatLineModificationsDa,
  groupOrdersByColumn,
  nextStatus,
  ORDER_TYPE_LABEL_DA,
  type KitchenOrder,
} from "@/lib/kds";

function makeOrder(overrides: Partial<KitchenOrder> = {}): KitchenOrder {
  return {
    id: "order-1",
    orderNumber: 1,
    type: "takeaway",
    status: "paid",
    createdAt: "2026-07-07T10:00:00.000Z",
    lines: [],
    ...overrides,
  };
}

describe("nextStatus", () => {
  it("advances paid -> in_progress -> ready -> completed", () => {
    expect(nextStatus("paid")).toBe("in_progress");
    expect(nextStatus("in_progress")).toBe("ready");
    expect(nextStatus("ready")).toBe("completed");
  });

  it("returns null for completed (nothing to advance to)", () => {
    expect(nextStatus("completed")).toBeNull();
  });
});

describe("groupOrdersByColumn", () => {
  it("buckets orders by status into nye/iGang/klar", () => {
    const nye = makeOrder({ id: "a", status: "paid" });
    const iGang = makeOrder({ id: "b", status: "in_progress" });
    const klar = makeOrder({ id: "c", status: "ready" });
    const done = makeOrder({ id: "d", status: "completed" });

    const grouped = groupOrdersByColumn([nye, iGang, klar, done]);

    expect(grouped.nye.map((o) => o.id)).toEqual(["a"]);
    expect(grouped.iGang.map((o) => o.id)).toEqual(["b"]);
    expect(grouped.klar.map((o) => o.id)).toEqual(["c"]);
  });

  it("sorts each column oldest first (ascending createdAt)", () => {
    const newer = makeOrder({ id: "newer", status: "paid", createdAt: "2026-07-07T10:05:00Z" });
    const older = makeOrder({ id: "older", status: "paid", createdAt: "2026-07-07T10:00:00Z" });

    const grouped = groupOrdersByColumn([newer, older]);

    expect(grouped.nye.map((o) => o.id)).toEqual(["older", "newer"]);
  });

  it("returns empty arrays for a column with no orders", () => {
    const grouped = groupOrdersByColumn([]);
    expect(grouped).toEqual({ nye: [], iGang: [], klar: [] });
  });
});

describe("formatOrderAge", () => {
  it("formats elapsed seconds as mm:ss", () => {
    const createdAt = "2026-07-07T10:00:00.000Z";
    const now = new Date("2026-07-07T10:00:05.000Z").getTime();
    expect(formatOrderAge(createdAt, now)).toBe("00:05");
  });

  it("formats minutes and seconds", () => {
    const createdAt = "2026-07-07T10:00:00.000Z";
    const now = new Date("2026-07-07T10:07:42.000Z").getTime();
    expect(formatOrderAge(createdAt, now)).toBe("07:42");
  });

  it("pads single-digit minutes and seconds", () => {
    const createdAt = "2026-07-07T10:00:00.000Z";
    const now = new Date("2026-07-07T10:01:03.000Z").getTime();
    expect(formatOrderAge(createdAt, now)).toBe("01:03");
  });

  it("never goes negative if now is before createdAt (clock skew)", () => {
    const createdAt = "2026-07-07T10:00:05.000Z";
    const now = new Date("2026-07-07T10:00:00.000Z").getTime();
    expect(formatOrderAge(createdAt, now)).toBe("00:00");
  });

  it("formats past an hour as mm:ss with minutes > 59", () => {
    const createdAt = "2026-07-07T10:00:00.000Z";
    const now = new Date("2026-07-07T11:05:00.000Z").getTime();
    expect(formatOrderAge(createdAt, now)).toBe("65:00");
  });
});

describe("formatLineModificationsDa", () => {
  it("prefixes removals with 'uden' and extras with 'ekstra'; options render plain", () => {
    const lines = formatLineModificationsDa([
      { kind: "remove_ingredient", nameDa: "Løg", priceDeltaOre: 0 },
      { kind: "add_extra", nameDa: "Bacon", priceDeltaOre: 800 },
      { kind: "option", nameDa: "Stor", priceDeltaOre: 500 },
    ]);
    expect(lines).toEqual(["uden Løg", "ekstra Bacon", "Stor"]);
  });

  it("returns an empty array for no modifications", () => {
    expect(formatLineModificationsDa([])).toEqual([]);
  });
});

describe("labels", () => {
  it("has Danish order-type labels", () => {
    expect(ORDER_TYPE_LABEL_DA.dine_in).toBe("Spis her");
    expect(ORDER_TYPE_LABEL_DA.takeaway).toBe("Tag med");
  });

  it("has Danish column labels", () => {
    expect(COLUMN_LABEL_DA.nye).toBe("Nye");
    expect(COLUMN_LABEL_DA.iGang).toBe("I gang");
    expect(COLUMN_LABEL_DA.klar).toBe("Klar");
  });
});

describe("applyKitchenOrderEvent (insert/update/dedupe/out-of-order reducer)", () => {
  it("inserts a brand-new order", () => {
    const result = applyKitchenOrderEvent([], makeOrder({ id: "a" }));
    expect(result.map((o) => o.id)).toEqual(["a"]);
  });

  it("updates an existing order in place when the incoming status is a forward transition", () => {
    const existing = makeOrder({ id: "a", status: "paid" });
    const incoming = makeOrder({ id: "a", status: "in_progress" });

    const result = applyKitchenOrderEvent([existing], incoming);

    expect(result).toHaveLength(1);
    expect(result[0].status).toBe("in_progress");
  });

  it("dedupes: applying the identical event twice never creates a duplicate entry", () => {
    const order = makeOrder({ id: "a" });
    const once = applyKitchenOrderEvent([], order);
    const twice = applyKitchenOrderEvent(once, order);
    expect(twice).toHaveLength(1);
  });

  it("ignores an out-of-order (stale) event whose status is BEHIND the current status", () => {
    const existing = makeOrder({ id: "a", status: "in_progress" });
    const staleInsert = makeOrder({ id: "a", status: "paid" }); // e.g. a delayed INSERT event

    const result = applyKitchenOrderEvent([existing], staleInsert);

    expect(result).toHaveLength(1);
    expect(result[0].status).toBe("in_progress"); // unchanged — the stale event is discarded
  });

  it("removes an order from the board once it reaches completed", () => {
    const existing = makeOrder({ id: "a", status: "ready" });
    const completedEvent = makeOrder({ id: "a", status: "completed" });

    const result = applyKitchenOrderEvent([existing], completedEvent);

    expect(result).toEqual([]);
  });

  it("leaves other orders untouched when applying an event for one order", () => {
    const a = makeOrder({ id: "a", status: "paid" });
    const b = makeOrder({ id: "b", status: "ready" });

    const result = applyKitchenOrderEvent([a, b], makeOrder({ id: "a", status: "in_progress" }));

    expect(result.find((o) => o.id === "b")).toEqual(b);
  });
});
