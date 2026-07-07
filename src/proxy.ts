import type { NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/proxy";

// Next.js 16 renamed the `middleware.ts` file convention to `proxy.ts`
// (node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/
// proxy.md — "middleware" is deprecated). This file must live next to `app`
// (i.e. under src/, since the app dir is src/app).
//
// Scoped to /admin/** only (narrower than the official @supabase/ssr
// example's near-every-route matcher): the kiosk and KDS routes never touch
// a cookie-backed Supabase session, so running Auth token-refresh logic on
// every kiosk/KDS page load would be pure overhead with no benefit.
export async function proxy(request: NextRequest) {
  return await updateSession(request);
}

export const config = {
  matcher: ["/admin/:path*"],
};
