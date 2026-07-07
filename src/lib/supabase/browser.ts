import { createBrowserClient } from "@supabase/ssr";

// Cookie-backed Supabase client for Client Components (admin login form,
// logout, restaurant switcher). Distinct from src/lib/supabase/client.ts
// (the plain anon `supabase-js` client used by the kiosk/KDS flows, which
// need no auth session at all): this one stores the session in cookies via
// @supabase/ssr so the server (layout.tsx, src/proxy.ts) can read it too.
// A factory, not a module-level singleton, per the current @supabase/ssr
// Next.js docs (github.com/vercel/next.js/tree/canary/examples/with-supabase).
export function createClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  );
}
