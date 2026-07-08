import { describe, expect, it } from "vitest";
import {
  ADMIN_STATUS_LABEL_DA,
  copenhagenDayRangeUtc,
  filterOrdersByStatus,
  formatOrderTimeDa,
  isAdminOrderStatus,
  sortOrdersNewestFirst,
  STATUS_FILTER_ALL,
  todayInCopenhagen,
  type AdminOrder,
} from "@/lib/admin-orders";

function makeOrder(overrides: Partial<AdminOrder> = {}): AdminOrder {
  return {
    id: "order-1",
    orderNumber: 1,
    type: "takeaway",
    status: "paid",
    createdAt: "2026-07-08T10:00:00.000Z",
    totalOre: 6900,
    lines: [],
    ...overrides,
  };
}

describe("isAdminOrderStatus", () => {
  it("accepts all six order statuses", () => {
    for (const status of [
      "pending_payment",
      "paid",
      "in_progress",
      "ready",
      "completed",
      "cancelled",
    ]) {
      expect(isAdminOrderStatus(status)).toBe(true);
    }
  });

  it("rejects an unknown status", () => {
    expect(isAdminOrderStatus("refunded")).toBe(false);
  });
});

describe("ADMIN_STATUS_LABEL_DA", () => {
  it("has a Danish label for every status", () => {
    expect(ADMIN_STATUS_LABEL_DA.pending_payment).toBe("Afventer betaling");
    expect(ADMIN_STATUS_LABEL_DA.paid).toBe("Betalt");
    expect(ADMIN_STATUS_LABEL_DA.in_progress).toBe("I gang");
    expect(ADMIN_STATUS_LABEL_DA.ready).toBe("Klar");
    expect(ADMIN_STATUS_LABEL_DA.completed).toBe("Afsluttet");
    expect(ADMIN_STATUS_LABEL_DA.cancelled).toBe("Annulleret");
  });
});

describe("filterOrdersByStatus", () => {
  it("returns every order when the filter is 'all'", () => {
    const orders = [makeOrder({ status: "paid" }), makeOrder({ status: "completed", id: "o2" })];
    expect(filterOrdersByStatus(orders, STATUS_FILTER_ALL)).toHaveLength(2);
  });

  it("keeps only orders matching the given status", () => {
    const orders = [
      makeOrder({ id: "a", status: "paid" }),
      makeOrder({ id: "b", status: "ready" }),
      makeOrder({ id: "c", status: "paid" }),
    ];
    const result = filterOrdersByStatus(orders, "paid");
    expect(result.map((o) => o.id)).toEqual(["a", "c"]);
  });
});

describe("sortOrdersNewestFirst", () => {
  it("sorts descending by createdAt without mutating the input", () => {
    const orders = [
      makeOrder({ id: "old", createdAt: "2026-07-08T08:00:00.000Z" }),
      makeOrder({ id: "new", createdAt: "2026-07-08T12:00:00.000Z" }),
      makeOrder({ id: "mid", createdAt: "2026-07-08T10:00:00.000Z" }),
    ];
    const sorted = sortOrdersNewestFirst(orders);
    expect(sorted.map((o) => o.id)).toEqual(["new", "mid", "old"]);
    expect(orders.map((o) => o.id)).toEqual(["old", "new", "mid"]); // original untouched
  });
});

describe("formatOrderTimeDa", () => {
  it("formats an ISO timestamp as Copenhagen local time, da-DK style", () => {
    // 2026-07-08 is CEST (UTC+2): 10:00 UTC -> 12:00 local. da-DK renders
    // clock times with a period separator ("12.00"), not a colon.
    expect(formatOrderTimeDa("2026-07-08T10:00:00.000Z")).toBe("12.00");
  });

  it("formats a winter (CET, UTC+1) timestamp correctly", () => {
    expect(formatOrderTimeDa("2026-01-08T10:00:00.000Z")).toBe("11.00");
  });
});

describe("todayInCopenhagen", () => {
  it("returns YYYY-MM-DD for a given instant", () => {
    expect(todayInCopenhagen(Date.parse("2026-07-08T10:00:00.000Z"))).toBe("2026-07-08");
  });

  it("rolls over to the next Copenhagen day after local midnight even though UTC hasn't", () => {
    // 2026-07-08T23:30:00Z is 2026-07-09T01:30 in Copenhagen (CEST, +2).
    expect(todayInCopenhagen(Date.parse("2026-07-08T23:30:00.000Z"))).toBe("2026-07-09");
  });
});

describe("copenhagenDayRangeUtc", () => {
  it("computes the UTC range for a CEST (summer) calendar day", () => {
    const { startUtc, endUtc } = copenhagenDayRangeUtc("2026-07-08");
    expect(startUtc).toBe("2026-07-07T22:00:00.000Z");
    expect(endUtc).toBe("2026-07-08T22:00:00.000Z");
  });

  it("computes the UTC range for a CET (winter) calendar day", () => {
    const { startUtc, endUtc } = copenhagenDayRangeUtc("2026-01-08");
    expect(startUtc).toBe("2026-01-07T23:00:00.000Z");
    expect(endUtc).toBe("2026-01-08T23:00:00.000Z");
  });
});
