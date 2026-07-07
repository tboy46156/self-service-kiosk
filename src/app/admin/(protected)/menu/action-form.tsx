"use client";

import { useActionState } from "react";
import { type ActionState, initialActionState } from "./action-state";

// Generic wrapper for every admin/menu form that needs inline Danish
// validation-error display (create/rename/edit forms). Uses useActionState
// per the bundled docs (node_modules/next/dist/docs/01-app/02-guides/
// forms.md, "Validation errors") — the Server Action itself decides
// success/failure and returns { error }, this component just renders it.
// Plain id-only mutations (toggle/move/delete/link) skip this entirely and
// use a bare Server Component `<form action={fn}>` instead — no client JS,
// no error UI needed since there's no free-text input to get wrong.
type ActionFormProps = {
  action: (state: ActionState, formData: FormData) => Promise<ActionState>;
  hidden?: Record<string, string>;
  submitLabel: string;
  children: React.ReactNode;
  className?: string;
};

export function ActionForm({ action, hidden, submitLabel, children, className }: ActionFormProps) {
  const [state, formAction, pending] = useActionState(action, initialActionState);

  return (
    <form action={formAction} className={className ?? "flex flex-col gap-3"}>
      {hidden &&
        Object.entries(hidden).map(([name, value]) => (
          <input key={name} type="hidden" name={name} value={value} />
        ))}
      {children}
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
        {submitLabel}
      </button>
    </form>
  );
}
