// A "use server" file (./actions.ts) may only export async functions — a
// plain value export like `initialActionState` would fail the build if it
// lived there and were imported into the Client Component action-form.tsx
// ("A 'use server' file can only export async functions"). Kept in its own
// plain module so both actions.ts (return type) and action-form.tsx (initial
// useActionState value) can import it without crossing that boundary.
export type ActionState = { error: string | null };
export const initialActionState: ActionState = { error: null };
