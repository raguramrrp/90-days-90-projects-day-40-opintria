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
          <h1 className="text-xl font-bold text-[#0F172A]">Reports & Analytics</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Generate evidence-backed CSV, Excel, and PDF reports from verified database records
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <button
            type="button"
            onClick={() => downloadFile(`/reports/export?report_type=${reportType}&format=csv`, `opintria_${reportType}.csv`)}
            className="inline-flex items-center gap-1 px-3 py-1.5 bg-white border border-slate-200 rounded-md hover:bg-slate-50 font-medium"
          >
            <Download className="w-3.5 h-3.5" /> CSV
          </button>
          <button
            type="button"
            onClick={() => downloadFile(`/reports/export?report_type=${reportType}&format=xlsx`, `opintria_${reportType}.xlsx`)}
            className="inline-flex items-center gap-1 px-3 py-1.5 bg-white border border-slate-200 rounded-md hover:bg-slate-50 font-medium"
          >
            <Download className="w-3.5 h-3.5" /> Excel (.xlsx)
          </button>
          <button
            type="button"
            onClick={() => downloadFile(`/reports/export?report_type=${reportType}&format=pdf`, `opintria_${reportType}.pdf`)}
            className="inline-flex items-center gap-1 px-3 py-1.5 bg-[#2563EB] text-white rounded-md hover:bg-[#1D4ED8] font-semibold"
          >
            <Download className="w-3.5 h-3.5" /> PDF
          </button>
        </div>
      </div>

      {/* Report Selector */}
      <div className="card-surface p-3 flex flex-wrap gap-2">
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
            className={`px-3 py-1.5 text-xs rounded-md font-medium transition-colors ${
              reportType === r.key
                ? "bg-[#0B1E3D] text-white"
                : "bg-slate-100 text-slate-700 hover:bg-slate-200"
            }`}
          >
            {r.title}
          </button>
        ))}
      </div>

      {isLoading ? (
        <div className="card-surface p-6 text-xs text-slate-500">Compiling report...</div>
      ) : (
        data && (
          <div className="card-surface p-5 space-y-4">
            <div className="flex flex-wrap gap-4 border-b border-slate-100 pb-3">
              {Object.entries(data.summary_metrics || {}).map(([k, v]) => (
                <div key={k} className="px-3 py-2 bg-slate-50 border border-slate-200 rounded text-xs">
                  <div className="text-slate-500">{k}</div>
                  <div className="text-base font-bold text-slate-900">{String(v)}</div>
                </div>
              ))}
            </div>

            {data.rows.length === 0 ? (
              <p className="text-xs text-slate-500">No records currently stored for this report type.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500">
                      {data.columns.map((col: string) => (
                        <th key={col} className="py-2 px-2 capitalize">
                          {col.replace(/_/g, " ")}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.rows.map((row: any, idx: number) => (
                      <tr key={idx}>
                        {data.columns.map((col: string) => (
                          <td key={col} className="py-2 px-2 text-slate-700 max-w-[260px] truncate">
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
