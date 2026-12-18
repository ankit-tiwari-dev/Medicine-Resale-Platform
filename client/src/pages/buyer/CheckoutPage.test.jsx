import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, cleanup, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";

const toastMock = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("react-hot-toast", () => ({ default: toastMock, toast: toastMock }));

const createPaymentOrder = vi.hoisted(() => vi.fn());
vi.mock("../../api/paymentApi", () => ({ createPaymentOrder, verifyPayment: vi.fn() }));
vi.mock("../../api/orderApi", () => ({
  getOrderDetails: vi.fn().mockResolvedValue({ data: { data: { amount: 100 } } }),
}));
vi.mock("../../hooks/useAuth", () => ({ useAuth: () => ({ user: { name: "Buyer" } }) }));

import CheckoutPage from "./CheckoutPage";

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.restoreAllMocks();
});

describe("CheckoutPage", () => {
  it("shows only the 'SDK failed to load' message when the Razorpay script cannot load", async () => {
    createPaymentOrder.mockResolvedValue({ data: { data: { id: "order_rzp_1" } } });

    // Make the Razorpay <script> tag fail to load, like a blocked network.
    const realAppend = document.body.appendChild.bind(document.body);
    vi.spyOn(document.body, "appendChild").mockImplementation((node) => {
      if (node.tagName === "SCRIPT") {
        setTimeout(() => node.onerror?.(new Event("error")), 0);
        return node;
      }
      return realAppend(node);
    });

    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={["/checkout?orderId=ORDER123"]}>
        <CheckoutPage />
      </MemoryRouter>
    );

    await user.click(screen.getByRole("button", { name: /PAY NOW/i }));

    await waitFor(() =>
      expect(toastMock.error).toHaveBeenCalledWith(
        "Razorpay SDK failed to load. Check your connection."
      )
    );
    expect(toastMock.error).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: /PAY NOW/i }).disabled).toBe(false);
  });
});
