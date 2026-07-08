import { describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getRestaurantSettingsAdmin } from "@/lib/admin-settings-data";

function fakeTable(result: { data: unknown; error: unknown }, calls?: [string, unknown][]) {
  const chain: Record<string, unknown> = {
    select: () => chain,
    eq: (column: string, value: unknown) => {
      calls?.push([column, value]);
      return chain;
    },
    maybeSingle: () => Promise.resolve(result),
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

describe("getRestaurantSettingsAdmin", () => {
  it("maps name + settings.welcome_text, keeping the raw settings object", async () => {
    const client = fakeClient({
      restaurants: fakeTable({
        data: { name: "Demo Burger", settings: { welcome_text: "Velkommen!", other_key: 1 } },
        error: null,
      }),
    });

    const result = await getRestaurantSettingsAdmin(client, "r1");

    expect(result).toEqual({
      name: "Demo Burger",
      welcomeText: "Velkommen!",
      settingsRaw: { welcome_text: "Velkommen!", other_key: 1 },
    });
  });

  it("defaults welcomeText to empty string when settings has no welcome_text key", async () => {
    const client = fakeClient({
      restaurants: fakeTable({ data: { name: "Demo Burger", settings: {} }, error: null }),
    });

    const result = await getRestaurantSettingsAdmin(client, "r1");
    expect(result?.welcomeText).toBe("");
  });

  it("scopes the read to the given restaurant id", async () => {
    const calls: [string, unknown][] = [];
    const client = fakeClient({
      restaurants: fakeTable({ data: { name: "Demo Burger", settings: {} }, error: null }, calls),
    });

    await getRestaurantSettingsAdmin(client, "r1");
    expect(calls).toContainEqual(["id", "r1"]);
  });

  it("returns null on a query error", async () => {
    const client = fakeClient({
      restaurants: fakeTable({ data: null, error: { message: "boom" } }),
    });

    expect(await getRestaurantSettingsAdmin(client, "r1")).toBeNull();
  });

  it("returns null when no row is found", async () => {
    const client = fakeClient({ restaurants: fakeTable({ data: null, error: null }) });
    expect(await getRestaurantSettingsAdmin(client, "r1")).toBeNull();
  });
});
