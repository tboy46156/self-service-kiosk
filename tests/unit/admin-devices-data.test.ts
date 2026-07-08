import { describe, expect, it } from "vitest";
import { listDevicesAdmin } from "@/lib/admin-devices-data";

// Fake DI'd Supabase client mirroring the .from().select().eq().order()
// chain listDevicesAdmin uses, same testing shape as
// tests/unit/admin-menu-data.test.ts / admin-orders-data.test.ts.
function fakeClient(rows: unknown[] | null, error: unknown = null) {
  const builder = {
    select: () => builder,
    eq: () => builder,
    order: () => Promise.resolve({ data: rows, error }),
  };
  return { from: () => builder } as never;
}

const rows = [
  {
    id: "d1",
    name: "Kiosk 1",
    kind: "kiosk",
    status: "paired",
    paired_at: "2026-07-08T09:00:00Z",
    created_at: "2026-07-08T08:00:00Z",
  },
  {
    id: "d2",
    name: "Køkken",
    kind: "kds",
    status: "pending",
    paired_at: null,
    created_at: "2026-07-08T08:05:00Z",
  },
];

describe("listDevicesAdmin", () => {
  it("maps device rows to the domain shape", async () => {
    const result = await listDevicesAdmin(fakeClient(rows), "r1");
    expect(result).toEqual([
      { id: "d1", name: "Kiosk 1", kind: "kiosk", status: "paired", pairedAt: "2026-07-08T09:00:00Z", createdAt: "2026-07-08T08:00:00Z" },
      { id: "d2", name: "Køkken", kind: "kds", status: "pending", pairedAt: null, createdAt: "2026-07-08T08:05:00Z" },
    ]);
  });

  it("drops rows with an unrecognized kind or status (defense in depth)", async () => {
    const result = await listDevicesAdmin(
      fakeClient([
        { id: "bad", name: "X", kind: "printer", status: "paired", paired_at: null, created_at: "2026-07-08T08:00:00Z" },
        rows[0],
      ]),
      "r1"
    );
    expect(result).toHaveLength(1);
    expect(result[0].id).toBe("d1");
  });

  it("returns an empty array on error", async () => {
    const result = await listDevicesAdmin(fakeClient(null, { message: "boom" }), "r1");
    expect(result).toEqual([]);
  });
});
