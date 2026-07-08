// A "use server" file (./actions.ts) may only export async functions, so
// the plain ActionState types + initial value live here (same pattern as
// ../menu/action-state.ts and ../settings/action-state.ts).
//
// createDeviceAction returns the freshly generated pairing code ONCE (it is
// only ever stored hashed) so the page can show it to the admin a single
// time — hence the extra `code`/`deviceName` fields beyond the shared
// { error } shape.
export type ActionState = { error: string | null };
export const initialActionState: ActionState = { error: null };

export type CreateDeviceState = {
  error: string | null;
  code: string | null;
  deviceName: string | null;
};
export const initialCreateDeviceState: CreateDeviceState = {
  error: null,
  code: null,
  deviceName: null,
};
