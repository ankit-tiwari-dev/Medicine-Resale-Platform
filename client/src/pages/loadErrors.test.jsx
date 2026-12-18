import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, cleanup, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Routes, Route } from "react-router-dom";

// Every API helper goes through this axios instance, so failing it here
// simulates "the server call failed" for all pages below.
const axiosMock = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  put: vi.fn(),
  patch: vi.fn(),
  delete: vi.fn(),
}));
vi.mock("../api/axiosInstance", () => ({ default: axiosMock }));
vi.mock("react-hot-toast", () => {
  const t = { success: vi.fn(), error: vi.fn() };
  return { default: t, toast: t };
});

import OrdersPage from "./user/OrdersPage";
import MyMedicinesPage from "./user/MyMedicinesPage";
import OrderTrackingPage from "./buyer/OrderTrackingPage";
import DisputesPage from "./public/DisputesPage";
import MedicineReviewsPage from "./public/MedicineReviewsPage";
import SellerReviewsPage from "./public/SellerReviewsPage";
import RiderTasksPage from "./rider/RiderTasksPage";
import RiderStatsPage from "./rider/RiderStatsPage";

const SERVER_MESSAGE = "Server unreachable, please try again";

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const pages = [
  ["OrdersPage", OrdersPage, "/orders", "/orders"],
  ["MyMedicinesPage", MyMedicinesPage, "/my-medicines", "/my-medicines"],
  ["OrderTrackingPage", OrderTrackingPage, "/orders/:id/tracking", "/orders/ORDER1/tracking"],
  ["DisputesPage", DisputesPage, "/disputes", "/disputes"],
  ["MedicineReviewsPage", MedicineReviewsPage, "/reviews/medicine/:medicineId", "/reviews/medicine/MED1"],
  ["SellerReviewsPage", SellerReviewsPage, "/reviews/seller/:sellerId", "/reviews/seller/SELLER1"],
  ["RiderTasksPage", RiderTasksPage, "/rider/tasks", "/rider/tasks"],
  ["RiderStatsPage", RiderStatsPage, "/rider/stats", "/rider/stats"],
];

describe("pages show a load error instead of an empty or fake state", () => {
  it.each(pages)("%s shows the server error and retries on click", async (_name, Page, path, url) => {
    axiosMock.get.mockRejectedValue({ response: { data: { message: SERVER_MESSAGE } } });
    const user = userEvent.setup();

    render(
      <MemoryRouter initialEntries={[url]}>
        <Routes>
          <Route path={path} element={<Page />} />
        </Routes>
      </MemoryRouter>
    );

    expect(await screen.findByText(SERVER_MESSAGE)).toBeTruthy();

    const callsBefore = axiosMock.get.mock.calls.length;
    await user.click(screen.getByRole("button", { name: /retry/i }));
    await waitFor(() => expect(axiosMock.get.mock.calls.length).toBeGreaterThan(callsBefore));
  });

  // List pages only: an empty successful response must still show the normal empty state.
  const emptyTitles = {
    OrdersPage: "No order records",
    MyMedicinesPage: "Your warehouse is empty",
    DisputesPage: "Clean resolution history",
    MedicineReviewsPage: "No efficacy data mapped",
    SellerReviewsPage: "No performance data",
    RiderTasksPage: "Assignment queue empty",
  };

  it.each(pages.filter(([name]) => name in emptyTitles))(
    "%s still shows its empty state, and no error, when the request succeeds with no data",
    async (name, Page, path, url) => {
      axiosMock.get.mockResolvedValue({ data: { success: true, data: [] } });

      render(
        <MemoryRouter initialEntries={[url]}>
          <Routes>
            <Route path={path} element={<Page />} />
          </Routes>
        </MemoryRouter>
      );

      // Waiting for the empty-state title proves loading finished before checking for errors.
      expect(await screen.findByText(emptyTitles[name])).toBeTruthy();
      expect(screen.queryByRole("alert")).toBeNull();
      expect(screen.queryByRole("button", { name: /retry/i })).toBeNull();
    }
  );
});