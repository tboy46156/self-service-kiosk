import { resolve } from "node:path";
import dotenv from "dotenv";

// The "db" test project talks to a local Supabase instance whose
// connection details live in `.env.local` (as printed by `npx supabase start`).
dotenv.config({ path: resolve(__dirname, "../../.env.local") });
