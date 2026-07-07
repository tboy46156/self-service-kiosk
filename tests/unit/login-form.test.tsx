import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { LoginForm } from "@/app/admin/login/login-form";

const push = vi.fn();
const refresh = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, refresh }),
}));

const signInWithPassword = vi.fn();
vi.mock("@/lib/supabase/browser", () => ({
  createClient: () => ({ auth: { signInWithPassword: (...args: unknown[]) => signInWithPassword(...args) } }),
}));

describe("LoginForm", () => {
  beforeEach(() => {
    push.mockClear();
    refresh.mockClear();
    signInWithPassword.mockReset();
  });

  it("renders Danish email/password fields and a login button, no signup link", () => {
    render(<LoginForm />);

    expect(screen.getByLabelText(/e-mail/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/adgangskode/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Log ind" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /opret/i })).not.toBeInTheDocument();
  });

  it("calls signInWithPassword with the entered credentials", async () => {
    signInWithPassword.mockResolvedValue({ data: { user: { id: "u1" } }, error: null });
    const user = userEvent.setup();
    render(<LoginForm />);

    await user.type(screen.getByLabelText(/e-mail/i), "ejer@demoburger.dk");
    await user.type(screen.getByLabelText(/adgangskode/i), "demo1234");
    await user.click(screen.getByRole("button", { name: "Log ind" }));

    await waitFor(() => expect(signInWithPassword).toHaveBeenCalledTimes(1));
    expect(signInWithPassword).toHaveBeenCalledWith({
      email: "ejer@demoburger.dk",
      password: "demo1234",
    });
  });

  it("on success: navigates to /admin and refreshes so the server layout re-evaluates the session", async () => {
    signInWithPassword.mockResolvedValue({ data: { user: { id: "u1" } }, error: null });
    const user = userEvent.setup();
    render(<LoginForm />);

    await user.type(screen.getByLabelText(/e-mail/i), "ejer@demoburger.dk");
    await user.type(screen.getByLabelText(/adgangskode/i), "demo1234");
    await user.click(screen.getByRole("button", { name: "Log ind" }));

    await waitFor(() => expect(push).toHaveBeenCalledWith("/admin"));
    expect(refresh).toHaveBeenCalled();
  });

  it("wrong password: shows a plain Danish error and does not navigate", async () => {
    signInWithPassword.mockResolvedValue({
      data: { user: null },
      error: { message: "Invalid login credentials" },
    });
    const user = userEvent.setup();
    render(<LoginForm />);

    await user.type(screen.getByLabelText(/e-mail/i), "ejer@demoburger.dk");
    await user.type(screen.getByLabelText(/adgangskode/i), "forkert");
    await user.click(screen.getByRole("button", { name: "Log ind" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Forkert e-mail eller adgangskode."
    );
    expect(push).not.toHaveBeenCalled();
  });

  it("disables the button while the request is in flight, preventing a double-submit", async () => {
    let resolveSignIn: (value: unknown) => void;
    signInWithPassword.mockReturnValue(
      new Promise((resolve) => {
        resolveSignIn = resolve;
      })
    );
    const user = userEvent.setup();
    render(<LoginForm />);

    await user.type(screen.getByLabelText(/e-mail/i), "ejer@demoburger.dk");
    await user.type(screen.getByLabelText(/adgangskode/i), "demo1234");
    const button = screen.getByRole("button", { name: "Log ind" });
    await user.click(button);

    expect(button).toBeDisabled();
    await user.click(button);
    expect(signInWithPassword).toHaveBeenCalledTimes(1);

    resolveSignIn!({ data: { user: { id: "u1" } }, error: null });
    await waitFor(() => expect(push).toHaveBeenCalled());
  });

  it("requires both fields before submitting (HTML required — no signInWithPassword call with blanks)", async () => {
    const user = userEvent.setup();
    render(<LoginForm />);

    await user.click(screen.getByRole("button", { name: "Log ind" }));

    expect(signInWithPassword).not.toHaveBeenCalled();
  });
});
