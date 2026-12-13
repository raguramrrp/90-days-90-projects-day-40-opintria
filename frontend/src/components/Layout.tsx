import { useState } from "react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  BarChart3,
  Bell,
  ChevronDown,
  Database,
  FileSearch,
  FolderSearch,
  GitCompare,
  LayoutDashboard,
  Menu,
  PackageSearch,
  Search,
  Settings,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  X,
} from "lucide-react";
import { apiFetch } from "../api/client";

const NAV_ITEMS = [
  { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { to: "/review-analyzer", label: "Review Analyzer", icon: FileSearch },
  { to: "/reviews", label: "Review Explorer", icon: FolderSearch },
  { to: "/products", label: "Product Intelligence", icon: PackageSearch },
  { to: "/price-comparison", label: "Price Comparison", icon: GitCompare },
  { to: "/reviewer-intelligence", label: "Reviewer Intelligence", icon: UserCheck },
  { to: "/investigations", label: "Investigations", icon: ShieldAlert },
  { to: "/reports", label: "Reports", icon: BarChart3 },
  { to: "/data-sources", label: "Data Sources", icon: Database },
  { to: "/settings", label: "Settings", icon: Settings },
];

export function Layout({ children }: { children: React.ReactNode }) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [notifOpen, setNotifOpen] = useState(false);
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const { data: searchData } = useQuery({
    queryKey: ["global-search", searchQuery],
    queryFn: () => apiFetch<any>(`/search?q=${encodeURIComponent(searchQuery)}`),
    enabled: searchQuery.trim().length >= 2,
  });

  const { data: notifData } = useQuery({
    queryKey: ["notifications"],
    queryFn: () => apiFetch<{ unread_count: number; items: any[] }>("/notifications"),
    refetchInterval: 30000,
  });

  const handleMarkRead = async (id: number) => {
    await apiFetch(`/notifications/${id}/read`, { method: "POST" });
    queryClient.invalidateQueries({ queryKey: ["notifications"] });
  };

  return (
    <div className="min-h-screen flex bg-[#F4F6FA]">
      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-slate-900/50 z-30 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Fixed Deep Navy Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-60 bg-[#0B1E3D] text-slate-200 flex flex-col justify-between transition-transform duration-150 lg:translate-x-0 ${
          sidebarOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div>
          <div className="flex items-center justify-between px-4 py-4 border-b border-white/10">
            <Link to="/dashboard" className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-md bg-amber-500/15 border border-amber-400/40 flex items-center justify-center">
                <ShieldCheck className="w-5 h-5 text-amber-400" />
              </div>
              <div>
                <div className="text-sm font-bold tracking-wide text-white leading-tight">OPINTRIA</div>
                <div className="text-[10px] text-slate-400 leading-tight">Review Integrity Intelligence</div>
              </div>
            </Link>
            <button
              type="button"
              className="lg:hidden text-slate-300 hover:text-white"
              onClick={() => setSidebarOpen(false)}
              aria-label="Close navigation"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <nav className="p-3 space-y-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  onClick={() => setSidebarOpen(false)}
                  className={({ isActive }) =>
                    `flex items-center gap-2.5 px-3 py-2 rounded-md text-xs font-medium transition-colors ${
                      isActive
                        ? "bg-[#2563EB] text-white"
                        : "text-slate-300 hover:bg-white/10 hover:text-white"
                    }`
                  }
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </NavLink>
              );
            })}
          </nav>
        </div>

        <div className="p-3">
          <div className="rounded-lg bg-[#102952] border border-white/10 p-3.5 text-center">
            <div className="w-8 h-8 mx-auto rounded-full bg-emerald-500/15 border border-emerald-400/30 flex items-center justify-center mb-2">
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
            </div>
            <p className="text-xs font-semibold text-white">Build Trust.</p>
            <p className="text-[11px] text-slate-300">Shop Confidently.</p>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-60 flex flex-col min-w-0">
        {/* Top White Header */}
        <header className="h-14 bg-white border-b border-slate-200 px-4 lg:px-6 flex items-center justify-between gap-4 sticky top-0 z-20">
          <div className="flex items-center gap-3 flex-1 max-w-xl relative">
            <button
              type="button"
              className="lg:hidden p-1.5 text-slate-600 hover:text-slate-900 rounded border border-slate-200"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open navigation"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search reviews, products or users..."
                className="w-full pl-9 pr-3 py-1.5 text-xs bg-[#F8FAFC] border border-slate-200 rounded-md focus:outline-none focus:border-[#2563EB]"
              />
              {searchQuery.trim().length >= 2 && searchData && (
                <div className="absolute left-0 right-0 mt-1 bg-white border border-slate-200 rounded-md shadow-lg z-50 max-h-80 overflow-y-auto p-2 text-xs">
                  {searchData.products?.length === 0 &&
                  searchData.reviews?.length === 0 &&
                  searchData.reviewers?.length === 0 ? (
                    <div className="p-2 text-slate-500">No matching records found.</div>
                  ) : (
                    <>
                      {searchData.products?.map((p: any) => (
                        <button
                          key={`p-${p.id}`}
                          type="button"
                          onClick={() => {
                            setSearchQuery("");
                            navigate(`/products/${p.id}`);
                          }}
                          className="w-full text-left px-2.5 py-1.5 hover:bg-slate-50 rounded flex justify-between"
                        >
                          <span className="font-medium text-slate-800">{p.name}</span>
                          <span className="text-slate-400">Product</span>
                        </button>
                      ))}
                      {searchData.reviews?.map((r: any) => (
                        <button
                          key={`r-${r.id}`}
                          type="button"
                          onClick={() => {
                            setSearchQuery("");
                            navigate(`/reviews/${r.id}`);
                          }}
                          className="w-full text-left px-2.5 py-1.5 hover:bg-slate-50 rounded flex justify-between"
                        >
                          <span className="truncate pr-2 text-slate-700">{r.snippet}</span>
                          <span className="text-slate-400 shrink-0">Review</span>
                        </button>
                      ))}
                      {searchData.reviewers?.map((rv: any) => (
                        <button
                          key={`rv-${rv.id}`}
                          type="button"
                          onClick={() => {
                            setSearchQuery("");
                            navigate(`/reviewers/${rv.id}`);
                          }}
                          className="w-full text-left px-2.5 py-1.5 hover:bg-slate-50 rounded flex justify-between"
                        >
                          <span className="font-medium text-slate-800">{rv.external_id}</span>
                          <span className="text-slate-400">Reviewer</span>
                        </button>
                      ))}
                    </>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-3 relative">
            <button
              type="button"
              onClick={() => setNotifOpen((v) => !v)}
              className="relative p-2 text-slate-600 hover:text-slate-900 rounded-md hover:bg-slate-100"
              aria-label="Notifications"
            >
              <Bell className="w-4 h-4" />
              {(notifData?.unread_count ?? 0) > 0 && (
                <span className="absolute top-1 right-1 w-4 h-4 text-[10px] font-bold bg-red-600 text-white rounded-full flex items-center justify-center">
                  {notifData?.unread_count}
                </span>
              )}
            </button>

            {notifOpen && (
              <div className="absolute right-0 top-11 w-80 bg-white border border-slate-200 rounded-md shadow-lg z-50 p-3 text-xs">
                <div className="font-semibold text-slate-900 mb-2">Notifications</div>
                {!notifData?.items?.length ? (
                  <p className="text-slate-500 py-2">No price alerts or system notifications recorded.</p>
                ) : (
                  <div className="space-y-2 max-h-60 overflow-y-auto">
                    {notifData.items.map((n: any) => (
                      <div key={n.id} className="p-2 rounded bg-slate-50 border border-slate-100 flex justify-between gap-2">
                        <span className={n.read_at ? "text-slate-500" : "text-slate-800 font-medium"}>{n.message}</span>
                        {!n.read_at && (
                          <button
                            type="button"
                            onClick={() => handleMarkRead(n.id)}
                            className="text-[#2563EB] hover:underline shrink-0"
                          >
                            Mark read
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            <Link
              to="/settings"
              className="flex items-center gap-2 pl-2 border-l border-slate-200 text-xs text-slate-700 hover:text-slate-900"
            >
              <div className="w-7 h-7 rounded-full bg-[#0B1E3D] text-white flex items-center justify-center text-[11px] font-semibold">
                OA
              </div>
              <span className="hidden sm:inline font-medium">Analyst</span>
              <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
            </Link>
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-6 max-w-[1440px] w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
