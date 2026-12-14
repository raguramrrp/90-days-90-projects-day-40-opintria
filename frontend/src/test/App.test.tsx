import { render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi, beforeEach } from "vitest";
import AppRoutes from "../App";

function renderApp(initialRoute = "/dashboard") {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={[initialRoute]}>
        <AppRoutes />
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe("OPINTRIA Marketplace UI", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("renders top marketplace navigation and product discovery empty state", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation((input) => {
      const url = String(input);
      if (url.includes("/notifications")) {
        return Promise.resolve(new Response(JSON.stringify({ unread_count: 0, items: [] }), { status: 200 }));
      }
      if (url.includes("/tracked-products")) {
        return Promise.resolve(new Response(JSON.stringify({ items: [] }), { status: 200 }));
      }
      if (url.includes("/discovery/highlights")) {
        return Promise.resolve(new Response(JSON.stringify({ total: 0, items: [] }), { status: 200 }));
      }
      return Promise.resolve(new Response(JSON.stringify({ items: [], total: 0 }), { status: 200 }));
    });

    renderApp("/dashboard");
    expect(screen.getByText("OPINTRIA")).toBeInTheDocument();
    expect(screen.getByText("Find a product. Compare its reviews and prices across stores.")).toBeInTheDocument();
    expect(screen.getByText("Discover")).toBeInTheDocument();
    expect(screen.getByText("Compare Prices")).toBeInTheDocument();
    expect(screen.getByText("Compare Products")).toBeInTheDocument();
    expect(screen.getByText("Trust Intelligence")).toBeInTheDocument();
    expect(screen.queryByText("Investigations")).not.toBeInTheDocument();
    expect(screen.queryByText("Data Sources")).not.toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText("No Matching Products Found")).toBeInTheDocument();
    });
  });

  it("renders Review Analyzer route cleanly", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ unread_count: 0, items: [] }), { status: 200 })
    );
    renderApp("/review-analyzer");
    expect(screen.getByText("Single Review Input")).toBeInTheDocument();
    expect(screen.getByText("Batch CSV / XLSX Upload")).toBeInTheDocument();
  });

  it("renders Compare Products page cleanly", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ items: [], total: 0 }), { status: 200 })
    );
    renderApp("/compare");
    expect(screen.getByText("Compare Products Side-by-Side")).toBeInTheDocument();
  });
});
