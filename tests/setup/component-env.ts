import "@testing-library/jest-dom/vitest";
import { afterEach } from "vitest";
import { cleanup } from "@testing-library/react";

// Vitest isn't configured with `test.globals: true`, so React Testing
// Library's automatic afterEach(cleanup) registration (which relies on a
// global `afterEach`) never fires on its own — do it explicitly so DOM nodes
// from one test don't leak into the next.
afterEach(() => {
  cleanup();
});
