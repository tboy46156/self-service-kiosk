import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

// Cookie-backed Supabase client for Server Components, Server Actions and
// Route Handlers under /admin/**. A fresh client per call (not a
// module-level singleton) — required because it reads the current request's
// cookies via next/headers, and recommended even outside that constraint per
// the current @supabase/ssr docs (avoids leaking one request's session into
// another under Fluid compute / concurrent requests).
export async function createClient() {
  const cookieStore = await cookies();

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options)
            );
          } catch {
            // Called from a Server Component, which can't write cookies.
            // Safe to ignore here because src/proxy.ts refreshes the session
            // on every request and writes the refreshed cookies itself.
          }
        },
      },
    }
  );
}
