"use client";

import { useActionState } from "react";
import {
  deleteDeviceAction,
  regenerateCodeAction,
  revokeDeviceAction,
} from "./actions";
import { initialActionState, initialCreateDeviceState } from "./action-state";

// Per-device owner actions (Task 11): re-issue a pairing code (re-pair),
// revoke (invalidates the device's credential on its next request — RLS +
// device_claim_valid check status='paired'), or delete. Rendered only for
// owners (the page decides); RLS (devices_owner_update/delete) is the real
// gate regardless. Each button is its own tiny form + useActionState so a
// Danish error shows inline next to the device it belongs to.
export function DeviceRowActions({ deviceId }: { deviceId: string }) {
  const [regenState, regenAction, regenPending] = useActionState(
    regenerateCodeAction,
    initialCreateDeviceState
  );
  const [revokeState, revokeFormAction, revokePending] = useActionState(
    revokeDeviceAction,
    initialActionState
  );
  const [deleteState, deleteFormAction, deletePending] = useActionState(
    deleteDeviceAction,
    initialActionState
  );

  const error = regenState.error ?? revokeState.error ?? deleteState.error;

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-2">
        <form action={regenAction}>
          <input type="hidden" name="deviceId" value={deviceId} />
          <button
            type="submit"
            disabled={regenPending}
            className="rounded-lg border border-zinc-300 px-3 py-1.5 text-xs font-semibold disabled:opacity-60 dark:border-zinc-700"
          >
            Ny kode
          </button>
        </form>

        <form action={revokeFormAction}>
          <input type="hidden" name="deviceId" value={deviceId} />
          <button
            type="submit"
            disabled={revokePending}
            className="rounded-lg border border-amber-400 px-3 py-1.5 text-xs font-semibold text-amber-700 disabled:opacity-60 dark:border-amber-700 dark:text-amber-300"
          >
            Spær
          </button>
        </form>

        <form action={deleteFormAction}>
          <input type="hidden" name="deviceId" value={deviceId} />
          <button
            type="submit"
            disabled={deletePending}
            className="rounded-lg border border-red-400 px-3 py-1.5 text-xs font-semibold text-red-700 disabled:opacity-60 dark:border-red-800 dark:text-red-300"
          >
            Slet
          </button>
        </form>
      </div>

      {regenState.code && (
        <div
          data-testid="regenerated-code-display"
          className="flex flex-col gap-1 rounded-lg border border-amber-400 bg-amber-50 p-3 dark:border-amber-700 dark:bg-amber-950"
        >
          <p className="text-xs">Ny kode (vises kun én gang):</p>
          <p className="text-2xl font-black tracking-[0.3em] tabular-nums">{regenState.code}</p>
        </div>
      )}

      {error && (
        <p role="alert" className="text-xs text-red-600 dark:text-red-400">
          {error}
        </p>
      )}
    </div>
  );
}
