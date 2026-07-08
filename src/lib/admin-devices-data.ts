// Admin devices read layer (Task 11): the device list the /admin/enheder
// page shows. DI'd Supabase client (the cookie-backed AUTHENTICATED client
// in real usage) so it's independently testable with a fake client, same
// shape as src/lib/admin-menu-data.ts / src/lib/admin-orders-data.ts. RLS
// (devices_members_select, Task 11 migration) restricts rows to the
// caller's restaurants; the explicit restaurant_id filter is defense in
// depth. The pairing_code_hash column is deliberately NEVER selected here —
// the list never needs it and it should not travel to the browser.
import type { SupabaseClient } from "@supabase/supabase-js";
import { isDeviceKind, isDeviceStatus, type DeviceKind, type DeviceStatus } from "./admin-devices";

export type AdminDevice = {
  id: string;
  name: string;
  kind: DeviceKind;
  status: DeviceStatus;
  pairedAt: string | null;
  createdAt: string;
};

type RawDevice = {
  id: string;
  name: string;
  kind: string;
  status: string;
  paired_at: string | null;
  created_at: string;
};

function mapDeviceRow(row: RawDevice): AdminDevice | null {
  if (!isDeviceKind(row.kind) || !isDeviceStatus(row.status)) return null;
  return {
    id: row.id,
    name: row.name,
    kind: row.kind,
    status: row.status,
    pairedAt: row.paired_at,
    createdAt: row.created_at,
  };
}

export async function listDevicesAdmin(
  client: SupabaseClient,
  restaurantId: string
): Promise<AdminDevice[]> {
  const { data, error } = await client
    .from("devices")
    .select("id, name, kind, status, paired_at, created_at")
    .eq("restaurant_id", restaurantId)
    .order("created_at", { ascending: true });

  if (error || !data) return [];

  return (data as RawDevice[])
    .map(mapDeviceRow)
    .filter((device): device is AdminDevice => device !== null);
}
