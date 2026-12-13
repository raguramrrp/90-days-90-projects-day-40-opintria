import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Download } from "lucide-react";
import { apiFetch, downloadFile } from "../api/client";

export function ReportsPage() {
  const [reportType, setReportType] = useState("review_authenticity");

  const { data, isLoading } = useQuery({
    queryKey: ["reports", reportType],
    queryFn: () => apiFetch<any>(`/reports?report_type=${reportType}`),
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[#20252D]">Reports & Exports</h1>
          <p className="text-xs text-[#697586] mt-0.5">
            Generate evidence-backed CSV, Excel, and PDF reports from stored product, price, and review records
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <button
            type="button"
            onClick={() => downloadFile(`/reports/export?report_type=${reportType}&format=csv`, `opintria_${reportType}.csv`)}
            className="btn-outline px-3 py-1.5 inline-flex items-center gap-1"
          >
            <Download className="w-3.5 h-3.5" /> CSV
          </button>
          <button
            type="button"
            onClick={() => downloadFile(`/reports/export?report_type=${reportType}&format=xlsx`, `opintria_${reportType}.xlsx`)}
            className="btn-outline px-3 py-1.5 inline-flex items-center gap-1"
          >
            <Download className="w-3.5 h-3.5" /> Excel (.xlsx)
          </button>
          <button
            type="button"
            onClick={() => downloadFile(`/reports/export?report_type=${reportType}&format=pdf`, `opintria_${reportType}.pdf`)}
            className="btn-primary px-3 py-1.5 inline-flex items-center gap-1"
          >
            <Download className="w-3.5 h-3.5" /> PDF
          </button>
        </div>
      </div>

      <div className="surface-panel p-3 flex flex-wrap gap-2">
        {(data?.available_reports || [
          { key: "review_authenticity", title: "Review Authenticity Report" },
          { key: "product_trust", title: "Product Trust Report" },
          { key: "marketplace_comparison", title: "Marketplace Comparison Report" },
          { key: "price_comparison", title: "Price Comparison Report" },
          { key: "reviewer_behaviour", title: "Reviewer Behaviour Report" },
          { key: "investigation_summary", title: "Suspicious Review Investigation Report" },
          { key: "brand_intelligence", title: "Brand-Level Review Intelligence Report" },
        ]).map((r: any) => (
          <button
            key={r.key}
            type="button"
            onClick={() => setReportType(r.key)}
            className={`px-3 py-1.5 text-xs rounded font-medium transition-colors ${
              reportType === r.key
                ? "bg-[#2457D6] text-white"
                : "bg-[#F5F6F8] text-[#20252D] border border-[#E4E7EC] hover:border-[#2457D6]"
            }`}
          >
            {r.title}
          </button>
        ))}
      </div>

      {isLoading ? (
        <div className="surface-panel p-6 text-xs text-[#697586]">Compiling report...</div>
      ) : (
        data && (
          <div className="surface-panel p-5 space-y-4">
            <div className="flex flex-wrap gap-4 border-b border-[#E4E7EC] pb-3 text-xs">
              {Object.entries(data.summary_metrics || {}).map(([k, v]) => (
                <div key={k} className="px-3 py-2 bg-[#F5F6F8] border border-[#E4E7EC] rounded">
                  <div className="text-[#697586]">{k}</div>
                  <div className="text-base font-bold text-[#20252D]">{String(v)}</div>
                </div>
              ))}
            </div>

            {data.rows.length === 0 ? (
              <p className="text-xs text-[#697586]">No records currently stored for this report type.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-[#E4E7EC] text-[#697586]">
                      {data.columns.map((col: string) => (
                        <th key={col} className="py-2 px-2 capitalize">
                          {col.replace(/_/g, " ")}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E4E7EC]">
                    {data.rows.map((row: any, idx: number) => (
                      <tr key={idx}>
                        {data.columns.map((col: string) => (
                          <td key={col} className="py-2 px-2 text-[#20252D] max-w-[260px] truncate">
                            {String(row[col] ?? "N/A")}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )
      )}
    </div>
  );
}
