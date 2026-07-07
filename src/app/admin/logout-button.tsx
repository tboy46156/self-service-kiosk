"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/browser";

// Shared by NoAccessScreen and the admin home page — same "sign out, go
// back to /admin/login, refresh so the server layout drops the session"
// behaviour either way.
export function LogoutButton({ className }: { className?: string }) {
  const router = useRouter();
  const [loggingOut, setLoggingOut] = useState(false);

  async function handleLogout() {
    if (loggingOut) return;
    setLoggingOut(true);
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push("/admin/login");
    router.refresh();
  }

  return (
    <button
      type="button"
      onClick={handleLogout}
      disabled={loggingOut}
      className={
        className ??
        "rounded-lg bg-zinc-900 px-4 py-2 font-semibold text-white disabled:opacity-60 dark:bg-white dark:text-zinc-900"
      }
    >
      Log ud
    </button>
  );
}
