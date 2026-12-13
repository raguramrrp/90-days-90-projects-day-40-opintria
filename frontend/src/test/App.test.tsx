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

describe("OPINTRIA Frontend", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("renders sidebar navigation and empty dashboard state when no reviews exist", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation((input) => {
      const url = String(input);
      if (url.includes("/notifications")) {
        return Promise.resolve(new Response(JSON.stringify({ unread_count: 0, items: [] }), { status: 200 }));
      }
      if (url.includes("/dashboard")) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              has_data: false,
              period_days: 30,
              kpis: { total_reviews: 0, suspicious_reviews: 0, verified_genuine_pct: 0, avg_trust_score: 0 },
              risk_distribution: { at_risk_pct: 0, genuine_pct: 0, suspicious_pct: 0, high_risk_pct: 0 },
              trends: [],
              highlighted_assessment: null,
              top_risk_factors: [],
              recent_reviews: [],
            }),
            { status: 200 }
          )
        );
      }
      return Promise.resolve(new Response(JSON.stringify({ items: [], total: 0 }), { status: 200 }));
    });

    renderApp("/dashboard");
    expect(screen.getByText("OPINTRIA")).toBeInTheDocument();
    expect(screen.getByText("Review Integrity Dashboard")).toBeInTheDocument();
    expect(screen.getByText("Price Comparison")).toBeInTheDocument();
    expect(screen.getByText("Data Sources")).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText("No Analyzed Reviews in Selected Period")).toBeInTheDocument();
    });
  });

  it("renders Review Analyzer route directly", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ unread_count: 0, items: [] }), { status: 200 })
    );
    renderApp("/review-analyzer");
    expect(screen.getByText("Single Review Analysis")).toBeInTheDocument();
    expect(screen.getByText("Batch CSV / XLSX Upload")).toBeInTheDocument();
  });
});
