"use client";

import { useActionState } from "react";
import { createDeviceAction } from "./actions";
import { initialCreateDeviceState } from "./action-state";

// "Ny enhed" form (Task 11): pick a kind + name, generate a 6-digit pairing
// code. The code is shown ONCE here (state.code) — it's only ever stored
// hashed, so it can never be shown again; the admin must note it down (or
// regenerate a fresh one later). useActionState per the bundled forms docs,
// same convention as ../settings/settings-form.tsx.
export function CreateDeviceForm() {
  const [state, formAction, pending] = useActionState(createDeviceAction, initialCreateDeviceState);

  return (
    <div className="flex flex-col gap-4 rounded-xl border border-zinc-200 p-4 dark:border-zinc-800">
      <h2 className="text-lg font-semibold">Ny enhed</h2>

      <form action={formAction} className="flex flex-col gap-3">
        <label className="flex flex-col gap-1 text-sm">
          Navn
          <input
            name="name"
            required
            maxLength={80}
            placeholder="F.eks. Kiosk ved indgangen"
            className="rounded-lg border border-zinc-300 px-3 py-2 dark:border-zinc-700 dark:bg-zinc-900"
          />
        </label>

        <label className="flex flex-col gap-1 text-sm">
          Type
          <select
            name="kind"
            defaultValue="kiosk"
            className="rounded-lg border border-zinc-300 px-3 py-2 dark:border-zinc-700 dark:bg-zinc-900"
          >
            <option value="kiosk">Kiosk</option>
            <option value="kds">Køkkenskærm</option>
          </select>
        </label>

        {state.error && (
          <p role="alert" className="text-sm text-red-600 dark:text-red-400">
            {state.error}
          </p>
        )}

        <button
          type="submit"
          disabled={pending}
          className="self-start rounded-lg bg-zinc-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60 dark:bg-white dark:text-zinc-900"
        >
          Opret enhed og vis kode
        </button>
      </form>

      {state.code && (
        <div
          data-testid="pairing-code-display"
          className="flex flex-col gap-2 rounded-lg border border-amber-400 bg-amber-50 p-4 dark:border-amber-700 dark:bg-amber-950"
        >
          <p className="text-sm font-medium">
            Kode til <strong>{state.deviceName}</strong> (vises kun én gang):
          </p>
          <p className="text-4xl font-black tracking-[0.3em] tabular-nums">{state.code}</p>
          <p className="text-xs text-zinc-600 dark:text-zinc-400">
            Indtast koden på enheden inden for 10 minutter. Notér den nu — den kan ikke vises igen.
          </p>
        </div>
      )}
    </div>
  );
}
