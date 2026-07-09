import { resolve } from "node:path";
import dotenv from "dotenv";

// Playwright's own test process is separate from the `next dev` server
// process (started by webServer in playwright.config.ts) — each needs its
// own copy of the local Supabase connection details. Same pattern as
// tests/setup/db-env.ts for the vitest "db" project.
dotenv.config({ path: resolve(__dirname, "../../../.env.local") });
