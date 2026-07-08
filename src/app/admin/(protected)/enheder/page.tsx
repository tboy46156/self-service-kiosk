import Link from "next/link";
import { requireAdminRestaurant } from "@/lib/admin-restaurant-server";
import { listDevicesAdmin } from "@/lib/admin-devices-data";
import {
  DEVICE_KIND_LABEL_DA,
  DEVICE_STATUS_LABEL_DA,
} from "@/lib/admin-devices";
import { CreateDeviceForm } from "./create-device-form";
import { DeviceRowActions } from "./device-row-actions";

// Admin Enheder (devices) page (Task 11): list this restaurant's kiosks and
// KDS screens, create new ones (generating a one-time pairing code), and —
// for owners — re-issue codes / revoke / delete. Members (staff or owner)
// can see the list and create devices; only owners see the per-row actions
// (RLS enforces this regardless — a staff member's revoke/delete is denied
// at the database).
export default async function AdminDevicesPage() {
  const { supabase, restaurantId, restaurantName, role } = await requireAdminRestaurant();
  const devices = await listDevicesAdmin(supabase, restaurantId);
  const isOwner = role === "owner";

  return (
    <div className="flex flex-1 flex-col gap-8 p-8">
      <div>
        <Link href="/admin" className="text-sm text-zinc-500 hover:underline dark:text-zinc-400">
          ← {restaurantName}
        </Link>
        <h1 className="text-2xl font-semibold">Enheder</h1>
        <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
          Par kiosker og køkkenskærme til denne restaurant. Åbn kioskens eller
          køkkenskærmens skærm og indtast koden herunder.
        </p>
      </div>

      <CreateDeviceForm />

      <div className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">Enheder ({devices.length})</h2>

        {devices.length === 0 ? (
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            Ingen enheder endnu. Opret en ovenfor.
          </p>
        ) : (
          <ul className="flex flex-col gap-3">
            {devices.map((device) => (
              <li
                key={device.id}
                data-testid="device-row"
                className="flex flex-col gap-3 rounded-xl border border-zinc-200 p-4 dark:border-zinc-800 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex flex-col gap-1">
                  <span className="font-semibold">{device.name}</span>
                  <span className="text-sm text-zinc-500 dark:text-zinc-400">
                    {DEVICE_KIND_LABEL_DA[device.kind]} ·{" "}
                    <span data-testid="device-status">
                      {DEVICE_STATUS_LABEL_DA[device.status]}
                    </span>
                    {device.pairedAt && (
                      <> · parret {new Date(device.pairedAt).toLocaleString("da-DK")}</>
                    )}
                  </span>
                </div>

                {isOwner && <DeviceRowActions deviceId={device.id} />}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
