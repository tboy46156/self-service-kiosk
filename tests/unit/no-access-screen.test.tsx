import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NoAccessScreen } from "@/app/admin/no-access-screen";

const push = vi.fn();
const refresh = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, refresh }),
}));

const signOut = vi.fn();
vi.mock("@/lib/supabase/browser", () => ({
  createClient: () => ({ auth: { signOut: (...args: unknown[]) => signOut(...args) } }),
}));

describe("NoAccessScreen", () => {
  beforeEach(() => {
    push.mockClear();
    refresh.mockClear();
    signOut.mockReset();
    signOut.mockResolvedValue({ error: null });
  });

  it("shows a friendly Danish 'ingen adgang' message", () => {
    render(<NoAccessScreen />);
    expect(screen.getByText(/ingen adgang/i)).toBeInTheDocument();
  });

  it("logging out calls signOut and returns to the login page", async () => {
    const user = userEvent.setup();
    render(<NoAccessScreen />);

    await user.click(screen.getByRole("button", { name: "Log ud" }));

    await waitFor(() => expect(signOut).toHaveBeenCalledTimes(1));
    expect(push).toHaveBeenCalledWith("/admin/login");
    expect(refresh).toHaveBeenCalled();
  });
});
