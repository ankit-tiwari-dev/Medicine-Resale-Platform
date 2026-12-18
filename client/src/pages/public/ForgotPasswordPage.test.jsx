import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, cleanup, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";

const navigate = vi.hoisted(() => vi.fn());
vi.mock("react-router-dom", async (importOriginal) => ({
  ...(await importOriginal()),
  useNavigate: () => navigate,
}));

const toastMock = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("react-hot-toast", () => ({ default: toastMock, toast: toastMock }));

const forgotPassword = vi.hoisted(() => vi.fn());
vi.mock("../../api/authApi", () => ({ forgotPassword, resetPassword: vi.fn() }));

const resetPasswordAuth = vi.hoisted(() => vi.fn());
vi.mock("../../hooks/useAuth", () => ({
  useAuth: () => ({ resetPassword: resetPasswordAuth }),
}));

import ForgotPasswordPage from "./ForgotPasswordPage";

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.useRealTimers();
});

const resetPasswordAs = async (role) => {
  forgotPassword.mockResolvedValue({ data: { success: true } });
  resetPasswordAuth.mockResolvedValue({ success: true, user: { role } });
  const user = userEvent.setup();

  render(
    <MemoryRouter>
      <ForgotPasswordPage />
    </MemoryRouter>
  );

  await user.type(screen.getByLabelText(/Email Address/i), "someone@example.com");
  await user.click(screen.getByRole("button", { name: /Send Reset Code/i }));

  await user.type(await screen.findByLabelText(/Verification Code/i), "123456");
  await user.type(screen.getByLabelText(/^New Password/i), "NewPass#123");
  await user.type(screen.getByLabelText(/Confirm New Password/i), "NewPass#123");
  await user.click(screen.getByRole("button", { name: /Update Password/i }));

  // The page waits 800 ms before navigating so the toast can be seen.
  await waitFor(() => expect(navigate).toHaveBeenCalled(), { timeout: 2000 });
  return navigate.mock.calls[0][0];
};

describe("ForgotPasswordPage redirect after reset", () => {
  it.each([
    ["buyer", "/dashboard"],
    ["seller", "/dashboard"],
    ["rider", "/rider"],
    ["admin", "/admin"],
  ])("sends a %s to %s", async (role, expectedPath) => {
    expect(await resetPasswordAs(role)).toBe(expectedPath);
  });
});
