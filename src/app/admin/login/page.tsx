import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { LoginForm } from "./login-form";

export default async function AdminLoginPage() {
  // Already logged in? Skip straight past the login form — /admin's own
  // layout re-checks membership, this is just avoiding a pointless detour.
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (data?.claims) redirect("/admin");

  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-8 p-8">
      <div className="flex flex-col items-center gap-2 text-center">
        <h1 className="text-2xl font-semibold">Log ind</h1>
        <p className="max-w-sm text-sm text-zinc-500 dark:text-zinc-400">
          Adgang oprettes af os for ejere og medarbejdere — der er ikke
          selvbetjent oprettelse. Kontakt os, hvis du mangler adgang.
        </p>
      </div>
      <LoginForm />
    </div>
  );
}
