"use client";

import { useActionState } from "react";
import { updateRestaurantSettingsAction } from "./actions";
import { initialActionState } from "./action-state";

// Client Component wrapper for the owner-editable settings form — uses
// useActionState (per node_modules/next/dist/docs/01-app/02-guides/
// forms.md's "Validation errors" pattern, same convention as
// ../menu/action-form.tsx) so a Danish validation error renders inline
// without a full navigation.
export function SettingsForm({ name, welcomeText }: { name: string; welcomeText: string }) {
  const [state, formAction, pending] = useActionState(updateRestaurantSettingsAction, initialActionState);

  return (
    <form action={formAction} className="flex flex-col gap-4">
      <label className="flex flex-col gap-1 text-sm">
        Restaurantnavn
        <input
          name="name"
          defaultValue={name}
          required
          className="rounded-lg border border-zinc-300 px-3 py-2 dark:border-zinc-700 dark:bg-zinc-900"
        />
      </label>

      <label className="flex flex-col gap-1 text-sm">
        Velkomsttekst (vises på kioskens startskærm)
        <textarea
          name="welcomeText"
          defaultValue={welcomeText}
          rows={3}
          maxLength={280}
          placeholder="F.eks. “Velkommen til Demo Burger — god fornøjelse!”"
          className="rounded-lg border border-zinc-300 px-3 py-2 dark:border-zinc-700 dark:bg-zinc-900"
        />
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
        Gem indstillinger
      </button>
    </form>
  );
}
