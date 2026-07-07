import { LogoutButton } from "./logout-button";

// Shown by the /admin layout when the logged-in user has no
// restaurant_members row for any restaurant (authenticated, but not
// provisioned as an owner/staff member). Only escape hatch is logging out —
// there is nothing else to do here in v1 (no self-service "request access").
export function NoAccessScreen() {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-6 p-8 text-center">
      <h1 className="text-2xl font-semibold">Ingen adgang</h1>
      <p className="max-w-sm text-sm text-zinc-500 dark:text-zinc-400">
        Din bruger er logget ind, men er ikke tilknyttet nogen restaurant.
        Kontakt os, hvis du mener, det er en fejl.
      </p>
      <LogoutButton />
    </div>
  );
}
