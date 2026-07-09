import { defineConfig, devices } from "@playwright/test";

// End-to-end tests (Task 13) against the real local stack (Supabase +
// `next dev`), NOT against mocks. Chromium only — see task-13-report.md for
// the disk-headroom reasoning (installing firefox/webkit too would blow the
// disk budget on this machine, and a single real browser engine is enough
// confidence for a kiosk product that only ever ships on one controlled
// device image).
//
// `workers: 1` / `fullyParallel: false` is deliberate, not a leftover
// default: every spec exercises the SAME seeded "Demo Burger" restaurant
// against the SAME running local Supabase instance (no per-test schema/
// tenant isolation - Task 3/11's seed data is a fixed demo tenant). Running
// specs concurrently would race on shared rows (order counters, item
// active-toggles, device tokens) and produce flaky, hard-to-debug
// cross-test interference. Serial execution trades speed for determinism,
// which matters more for a release-gate suite than for a large product.
export default defineConfig({
  testDir: "./tests/e2e",
  // Generous test/expect/action timeouts (not the usual defaults): `next
  // dev` compiles each route on first request (Turbopack lazy compilation),
  // which can take several seconds per never-before-hit route the first
  // time a fresh dev server sees it. tests/e2e/000-warmup.spec.ts hits every
  // route the rest of the suite needs before the timed assertions run, but
  // the timeouts stay high as a second line of defense (e.g. a slow CI
  // machine still compiling under load).
  timeout: 60_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"]],
  use: {
    baseURL: "http://localhost:3000",
    // Disk headroom on this machine is critically tight (see
    // task-13-report.md) — a run with video+trace retention on failure
    // dropped free space from 1.4Gi to ~350Mi in under 20s across two
    // concurrent browser contexts. Off by default; flip to
    // "retain-on-failure" locally when actively debugging a specific
    // failure with more headroom available.
    trace: "off",
    video: "off",
    actionTimeout: 15_000,
    navigationTimeout: 30_000,
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
  webServer: {
    command: "npm run dev",
    url: "http://localhost:3000",
    reuseExistingServer: true,
    timeout: 120_000,
  },
});
