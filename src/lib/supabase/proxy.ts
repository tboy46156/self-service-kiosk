import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

// Refreshes the Supabase Auth session cookie on /admin/** requests. Server
// Components can't write cookies (see src/lib/supabase/server.ts), so
// without this, an about-to-expire access token would never get refreshed
// and owners would be randomly logged out mid-session. This does NOT decide
// who gets in — /admin/layout.tsx (redirect to /admin/login, "ingen adgang"
// screen) is the actual, testable authorization gate; this is optimistic
// token upkeep only, matching the current @supabase/ssr Next.js pattern
// (github.com/vercel/next.js/tree/canary/examples/with-supabase,
// lib/supabase/proxy.ts's updateSession).
export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  // Do not add code between createServerClient and getClaims() — a mistake
  // here can make it very hard to debug users being randomly logged out.
  // getClaims() (not getSession()) so the token is actually verified/
  // refreshed here rather than trusted as-is.
  await supabase.auth.getClaims();

  return response;
}
