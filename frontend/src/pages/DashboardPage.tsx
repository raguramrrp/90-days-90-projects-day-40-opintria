import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "react-router-dom";
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  MessageSquare,
  Package,
  Search,
  ShieldCheck,
  Star,
} from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { apiFetch } from "../api/client";
import { EmptyState } from "../components/EmptyState";
import { RiskScoreBadge, RiskStatusDot } from "../components/RiskBadge";

export function DashboardPage() {
  const [days, setDays] = useState(30);
  const navigate = useNavigate();

  const { data, isLoading, error } = useQuery({
    queryKey: ["dashboard", days],
    queryFn: () => apiFetch<any>(`/dashboard?days=${days}`),
  });

  const handleInvestigate = async () => {
    if (!data?.highlighted_assessment) return;
    const hl = data.highlighted_assessment;
    try {
      const inv = await apiFetch<{ id: number }>("/investigations", {
        method: "POST",
        body: JSON.stringify({
          title: `Review Investigation: ${hl.product_name}`,
          description: `Flagged from Dashboard Risk Assessment (${hl.risk_score}/100, ${hl.risk_category}).`,
          evidence_type: "review",
          reference_id: hl.review_id,
          notes: hl.summary,
        }),
      });
      navigate(`/investigations/${inv.id}`);
    } catch {
      navigate(`/reviews/${hl.review_id}`);
    }
  };

  const donutData = data?.has_data
    ? [
        { name: "Genuine", value: data.risk_distribution.genuine_pct, color: "#10B981" },
        { name: "Suspicious", value: data.risk_distribution.suspicious_pct, color: "#F59E0B" },
        { name: "High Risk", value: data.risk_distribution.high_risk_pct, color: "#EF4444" },
      ]
    : [];

  const gaugeScore = data?.highlighted_assessment?.risk_score ?? 0;
  const gaugeData = [
    { name: "Risk", value: gaugeScore, color: gaugeScore >= 60 ? "#EF4444" : gaugeScore >= 30 ? "#F59E0B" : "#10B981" },
    { name: "Remaining", value: Math.max(0, 100 - gaugeScore), color: "#E2E8F0" },
  ];

  return (
    <div className="space-y-5">
      {/* Page Title & Contextual Period Filter */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[#0F172A]">Review Integrity Dashboard</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Detect suspicious reviews and verify genuine cross-marketplace feedback
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="inline-flex items-center gap-2 bg-white border border-slate-200 rounded-md px-3 py-1.5 text-xs text-slate-700">
            <Calendar className="w-3.5 h-3.5 text-slate-400" />
            <select
              value={days}
              onChange={(e) => setDays(Number(e.target.value))}
              aria-label="Date range filter"
              className="bg-transparent focus:outline-none font-medium"
            >
              <option value={7}>Last 7 Days</option>
              <option value={30}>Last 30 Days</option>
              <option value={90}>Last 90 Days</option>
              <option value={365}>Last 365 Days</option>
            </select>
          </div>
        </div>
      </div>

      {isLoading && <div className="card-surface p-8 text-xs text-slate-500">Loading dashboard metrics...</div>}
      {error && <div className="card-surface p-4 text-xs text-red-600 border-red-200">{(error as Error).message}</div>}

      {data && !data.has_data && (
        <EmptyState
          icon={ShieldCheck}
          title="No Analyzed Reviews in Selected Period"
          description="Connect an authorized marketplace source, import a CSV/XLSX review batch, or submit a review in Review Analyzer to compute authenticity metrics."
          actionLabel="Open Review Analyzer"
          actionTo="/review-analyzer"
        />
      )}

      {data && data.has_data && (
        <>
          {/* Top KPI Row */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <div className="card-surface p-4 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-blue-50 text-[#2563EB] flex items-center justify-center shrink-0">
                  <MessageSquare className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-xs text-slate-500 font-medium">Total Reviews Analyzed</div>
                  <div className="text-xl font-bold text-slate-900 mt-0.5">
                    {data.kpis.total_reviews.toLocaleString()}
                  </div>
                </div>
              </div>
            </div>

            <div className="card-surface p-4 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-red-50 text-red-600 flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-xs text-slate-500 font-medium">Suspicious Reviews</div>
                  <div className="text-xl font-bold text-slate-900 mt-0.5">
                    {data.kpis.suspicious_reviews.toLocaleString()}
                  </div>
                </div>
              </div>
            </div>

            <div className="card-surface p-4 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-xs text-slate-500 font-medium">Verified Genuine</div>
                  <div className="text-xl font-bold text-slate-900 mt-0.5">
                    {data.kpis.verified_genuine_pct}%
                  </div>
                </div>
              </div>
            </div>

            <div className="card-surface p-4 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-amber-50 text-amber-500 flex items-center justify-center shrink-0">
                  <Star className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-xs text-slate-500 font-medium">Avg Trust Score</div>
                  <div className="text-xl font-bold text-slate-900 mt-0.5">
                    {data.kpis.avg_trust_score} <span className="text-xs font-normal text-slate-400">/100</span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Middle Section: Risk Distribution | Trend Analysis | Risk Assessment */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Risk Distribution Donut */}
            <div className="card-surface p-4 lg:col-span-4 flex flex-col justify-between">
              <h2 className="text-sm font-semibold text-slate-900 mb-2">Risk Distribution</h2>
              <div className="flex items-center gap-4">
                <div className="w-40 h-40 relative shrink-0">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={donutData}
                        dataKey="value"
                        innerRadius={44}
                        outerRadius={66}
                        paddingAngle={2}
                        stroke="none"
                        isAnimationActive={false}
                      >
                        {donutData.map((entry) => (
                          <Cell key={entry.name} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip formatter={(v: number) => `${v}%`} />
                    </PieChart>
                  </ResponsiveContainer>
                  <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                    <span className="text-lg font-bold text-slate-900">{data.risk_distribution.at_risk_pct}%</span>
                    <span className="text-[11px] text-slate-500">At Risk</span>
                  </div>
                </div>
                <div className="space-y-2.5 text-xs flex-1">
                  {donutData.map((item) => (
                    <div key={item.name} className="flex items-center justify-between">
                      <span className="flex items-center gap-2 text-slate-700">
                        <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: item.color }} />
                        {item.name}
                      </span>
                      <span className="font-semibold text-slate-900">{item.value}%</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Trend Analysis */}
            <div className="card-surface p-4 lg:col-span-5 flex flex-col">
              <div className="flex items-center justify-between mb-2">
                <h2 className="text-sm font-semibold text-slate-900">Trend Analysis</h2>
                <div className="flex items-center gap-3 text-[11px] text-slate-600">
                  <span className="flex items-center gap-1">
                    <span className="w-2 h-2 rounded-full bg-[#2563EB]" /> Genuine
                  </span>
                  <span className="flex items-center gap-1">
                    <span className="w-2 h-2 rounded-full bg-[#EF4444]" /> Suspicious
                  </span>
                </div>
              </div>
              <div className="h-44 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={data.trends} margin={{ top: 8, right: 8, left: -24, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis dataKey="date" tick={{ fontSize: 10, fill: "#64748B" }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 10, fill: "#64748B" }} />
                    <Tooltip />
                    <Area
                      type="monotone"
                      dataKey="genuine"
                      stroke="#2563EB"
                      fill="#DBEAFE"
                      strokeWidth={2}
                      isAnimationActive={false}
                    />
                    <Area
                      type="monotone"
                      dataKey="suspicious"
                      stroke="#EF4444"
                      fill="#FEE2E2"
                      strokeWidth={2}
                      isAnimationActive={false}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Risk Assessment Gauge */}
            <div className="card-surface p-4 lg:col-span-3 flex flex-col justify-between">
              <h2 className="text-sm font-semibold text-slate-900">Risk Assessment</h2>
              {data.highlighted_assessment && (
                <>
                  <div className="h-28 w-full relative flex items-center justify-center">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={gaugeData}
                          dataKey="value"
                          startAngle={180}
                          endAngle={0}
                          innerRadius={48}
                          outerRadius={66}
                          cy="80%"
                          stroke="none"
                          isAnimationActive={false}
                        >
                          {gaugeData.map((entry) => (
                            <Cell key={entry.name} fill={entry.color} />
                          ))}
                        </Pie>
                      </PieChart>
                    </ResponsiveContainer>
                    <div className="absolute bottom-1 text-center">
                      <div className="text-xl font-bold text-slate-900">
                        {Math.round(gaugeScore)} <span className="text-xs font-normal text-slate-400">/ 100</span>
                      </div>
                      <div
                        className={`text-xs font-semibold ${
                          gaugeScore >= 60 ? "text-red-600" : gaugeScore >= 30 ? "text-amber-600" : "text-emerald-600"
                        }`}
                      >
                        {data.highlighted_assessment.risk_category}
                      </div>
                    </div>
                  </div>
                  <p className="text-[11px] text-slate-500 text-center my-2">
                    {data.highlighted_assessment.summary}
                  </p>
                  <button
                    type="button"
                    onClick={handleInvestigate}
                    className="w-full py-2 px-3 rounded-md bg-[#DC2626] hover:bg-[#B91C1C] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <Search className="w-3.5 h-3.5" />
                    Investigate Review
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Lower Section: Recent Reviews Table | Top Risk Factors */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="card-surface p-4 lg:col-span-8">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-sm font-semibold text-slate-900">Recent Reviews</h2>
                <Link
                  to="/reviews"
                  className="text-xs font-medium text-[#2563EB] hover:underline inline-flex items-center gap-1"
                >
                  View All Reviews <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500 font-medium">
                      <th className="py-2 pr-3">Review</th>
                      <th className="py-2 px-2">Marketplace</th>
                      <th className="py-2 px-2">Risk Score</th>
                      <th className="py-2 px-2">Status</th>
                      <th className="py-2 pl-2 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.recent_reviews.map((rev: any) => (
                      <tr key={rev.id} className="hover:bg-slate-50">
                        <td className="py-2.5 pr-3">
                          <div className="flex items-center gap-2.5">
                            <div className="w-7 h-7 rounded bg-slate-100 text-slate-500 flex items-center justify-center shrink-0">
                              <Package className="w-3.5 h-3.5" />
                            </div>
                            <div className="min-w-0">
                              <div className="text-slate-800 font-medium truncate max-w-[260px]">
                                {rev.review_snippet}
                              </div>
                              <div className="text-[11px] text-slate-400 truncate max-w-[260px]">
                                {rev.product_name}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="py-2.5 px-2 text-slate-600 whitespace-nowrap">{rev.marketplace}</td>
                        <td className="py-2.5 px-2 whitespace-nowrap">
                          <RiskScoreBadge score={rev.risk_score} />
                        </td>
                        <td className="py-2.5 px-2 whitespace-nowrap">
                          <RiskStatusDot score={rev.risk_score} category={rev.status} />
                        </td>
                        <td className="py-2.5 pl-2 text-right whitespace-nowrap">
                          <Link
                            to={`/reviews/${rev.id}`}
                            className="inline-flex px-2.5 py-1 text-xs font-medium text-[#2563EB] bg-blue-50 hover:bg-blue-100 rounded border border-blue-200"
                          >
                            View
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="card-surface p-4 lg:col-span-4">
              <h2 className="text-sm font-semibold text-slate-900 mb-3">Top Risk Factors</h2>
              {data.top_risk_factors.length === 0 ? (
                <p className="text-xs text-slate-500 py-4">
                  No elevated risk indicators triggered across analyzed reviews.
                </p>
              ) : (
                <div className="space-y-3.5">
                  {data.top_risk_factors.map((f: any, idx: number) => {
                    const barColor =
                      idx === 0 ? "bg-red-500" : idx === 1 ? "bg-amber-500" : idx === 2 ? "bg-[#2563EB]" : "bg-slate-400";
                    return (
                      <div key={f.factor}>
                        <div className="flex items-center justify-between text-xs mb-1">
                          <span className="text-slate-700 font-medium truncate pr-2">{f.factor}</span>
                          <span className="text-slate-900 font-semibold shrink-0">{f.percentage}%</span>
                        </div>
                        <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                          <div
                            className={`h-full ${barColor} rounded-full`}
                            style={{ width: `${Math.min(100, f.percentage)}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
