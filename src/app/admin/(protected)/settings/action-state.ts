// Same "use server" export-restriction workaround as
// ../menu/action-state.ts: a "use server" file may only export async
// functions, so the plain ActionState type + initial value live here where
// both actions.ts (return type) and settings-form.tsx (useActionState's
// initial value) can import them without crossing that boundary.
export type ActionState = { error: string | null };
export const initialActionState: ActionState = { error: null };
