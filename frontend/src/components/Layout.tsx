import { useState } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Bell,
  Bookmark,
  ChevronDown,
  Copy,
  Database,
  FileBarChart,
  FileSearch,
  GitCompare,
  Menu,
  Search,
  Settings,
  ShieldAlert,
  Star,
  User,
  X,
} from "lucide-react";
import { apiFetch, getAuthToken } from "../api/client";
import { setCompareIds, useCompareIds } from "../utils/compareCart";

const SECONDARY_NAV = [
  { to: "/dashboard", label: "Discover" },
  { to: "/reviews", label: "Reviews" },
  { to: "/price-comparison", label: "Compare Prices" },
  { to: "/compare", label: "Compare Products" },
  { to: "/trust-intelligence", label: "Trust Intelligence" },
];

function loadRecentSearches(): string[] {
  try {
    const raw = localStorage.getItem("opintria_recent_searches");
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function Layout({ children }: { children: React.ReactNode }) {
  const [searchQuery, setSearchQuery] = useState("");
  const [searchFocused, setSearchFocused] = useState(false);
  const [recentSearches, setRecentSearches] = useState<string[]>(loadRecentSearches);
  const [notifOpen, setNotifOpen] = useState(false);
  const [savedOpen, setSavedOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [bookmarkletOpen, setBookmarkletOpen] = useState(false);
  const [bookmarkletCopied, setBookmarkletCopied] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const compareIds = useCompareIds();

  const navigate = useNavigate();
  const location = useLocation();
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

  const { data: trackedData } = useQuery({
    queryKey: ["tracked-products"],
    queryFn: () => apiFetch<{ items: any[] }>("/tracked-products"),
  });

  const hasToken = Boolean(getAuthToken());
  const { data: currentUser } = useQuery({
    queryKey: ["auth-me-nav", hasToken],
    queryFn: () => apiFetch<any>("/auth/me"),
    enabled: hasToken,
  });
  const isManager = Boolean(currentUser);

  const saveRecentSearch = (term: string) => {
    const clean = term.trim();
    if (!clean) return;
    const next = [clean, ...recentSearches.filter((s) => s !== clean)].slice(0, 5);
    setRecentSearches(next);
    try {
      localStorage.setItem("opintria_recent_searches", JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    saveRecentSearch(searchQuery);
    setSearchFocused(false);
    navigate(`/products?search=${encodeURIComponent(searchQuery.trim())}`);
  };

  const handleMarkRead = async (id: number) => {
    await apiFetch(`/notifications/${id}/read`, { method: "POST" });
    queryClient.invalidateQueries({ queryKey: ["notifications"] });
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F5F6F8] text-[#20252D] overflow-x-hidden">
      {/* Primary Marketplace Header */}
      <header className="bg-white border-b border-[#E4E7EC] sticky top-0 z-30">
        <div className="max-w-[1380px] mx-auto px-3 sm:px-6 h-16 flex items-center justify-between gap-2 sm:gap-4">
          {/* Left: OPINTRIA Wordmark + Symbol */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="md:hidden p-2 border border-[#E4E7EC] rounded text-[#20252D]"
              aria-label="Toggle navigation"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
            <Link to="/dashboard" className="flex items-center gap-2.5">
              <svg
                width="34"
                height="34"
                viewBox="0 0 32 32"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                aria-hidden="true"
                className="shrink-0"
              >
                <path
                  d="M16 3L27 7.5V15.5C27 22.1 22.3 27.6 16 29.5C9.7 27.6 5 22.1 5 15.5V7.5L16 3Z"
                  stroke="#2457D6"
                  strokeWidth="2.4"
                  strokeLinejoin="round"
                />
                <path
                  d="M11.2 16.2L14.5 19.5L21.2 12.5"
                  stroke="#F5A623"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              <div className="leading-none">
                <span className="text-lg font-bold tracking-tight text-[#20252D]">OPINTRIA</span>
                <span className="hidden sm:block text-[11px] font-medium text-[#697586] mt-0.5">
                  Review & Price Comparison
                </span>
              </div>
            </Link>
          </div>

          {/* Centre: Global Product / Review Search */}
          <form onSubmit={handleSearchSubmit} className="flex-1 max-w-2xl relative hidden sm:block">
            <div className="flex items-center border border-[#E4E7EC] rounded bg-[#F5F6F8] focus-within:bg-white focus-within:border-[#2457D6]">
              <Search className="w-4 h-4 text-[#697586] ml-3.5 shrink-0" />
              <input
                type="text"
                value={searchQuery}
                onFocus={() => setSearchFocused(true)}
                onBlur={() => setTimeout(() => setSearchFocused(false), 180)}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by product, brand, model, review or marketplace..."
                className="w-full px-3 py-2 text-sm bg-transparent focus:outline-none text-[#20252D] placeholder:text-[#697586]"
              />
              <button
                type="submit"
                className="px-4 py-2 bg-[#2457D6] hover:bg-[#1D47B3] text-white text-sm font-semibold rounded-r transition-colors"
              >
                Search
              </button>
            </div>

            {searchFocused && (searchQuery.trim().length >= 2 || recentSearches.length > 0) && (
              <div className="absolute left-0 right-0 mt-1 bg-white border border-[#E4E7EC] rounded shadow-lg z-50 max-h-80 overflow-y-auto p-2 text-xs">
                {searchQuery.trim().length < 2 && recentSearches.length > 0 && (
                  <div>
                    <div className="px-2 py-1 text-[10px] uppercase tracking-wider font-semibold text-[#697586]">
                      Recent Searches
                    </div>
                    {recentSearches.map((term) => (
                      <button
                        key={term}
                        type="button"
                        onMouseDown={() => {
                          setSearchQuery(term);
                          navigate(`/products?search=${encodeURIComponent(term)}`);
                        }}
                        className="w-full text-left px-2.5 py-1.5 hover:bg-[#F5F6F8] rounded text-[#20252D]"
                      >
                        {term}
                      </button>
                    ))}
                  </div>
                )}

                {searchQuery.trim().length >= 2 && searchData && (
                  <>
                    {!searchData.products?.length &&
                    !searchData.reviews?.length &&
                    !searchData.reviewers?.length ? (
                      <div className="p-2 text-[#697586]">No matching products, reviews, or reviewers found.</div>
                    ) : (
                      <>
                        {searchData.products?.map((p: any) => (
                          <button
                            key={`p-${p.id}`}
                            type="button"
                            onMouseDown={() => {
                              saveRecentSearch(p.name);
                              setSearchQuery("");
                              navigate(`/products/${p.id}`);
                            }}
                            className="w-full text-left px-2.5 py-1.5 hover:bg-[#F5F6F8] rounded flex justify-between"
                          >
                            <span className="font-medium text-[#20252D]">{p.name}</span>
                            <span className="text-[#697586]">Product · {p.brand}</span>
                          </button>
                        ))}
                        {searchData.reviews?.map((r: any) => (
                          <button
                            key={`r-${r.id}`}
                            type="button"
                            onMouseDown={() => {
                              setSearchQuery("");
                              navigate(`/reviews/${r.id}`);
                            }}
                            className="w-full text-left px-2.5 py-1.5 hover:bg-[#F5F6F8] rounded flex justify-between gap-3"
                          >
                            <span className="truncate text-[#20252D]">{r.snippet}</span>
                            <span className="text-[#697586] shrink-0">Review</span>
                          </button>
                        ))}
                        {isManager &&
                          searchData.reviewers?.map((rv: any) => (
                            <button
                              key={`rv-${rv.id}`}
                              type="button"
                              onMouseDown={() => {
                                setSearchQuery("");
                                navigate(`/reviewers/${rv.id}`);
                              }}
                              className="w-full text-left px-2.5 py-1.5 hover:bg-[#F5F6F8] rounded flex justify-between"
                            >
                              <span className="font-medium text-[#20252D]">{rv.external_id}</span>
                              <span className="text-[#697586]">Reviewer</span>
                            </button>
                          ))}
                      </>
                    )}
                  </>
                )}
              </div>
            )}
          </form>

          {/* Right: Notifications, Saved Products, Account & Utility Menu */}
          <div className="flex items-center gap-1 sm:gap-2 relative shrink-0">
            <button
              type="button"
              onClick={() => {
                setSavedOpen((v) => !v);
                setNotifOpen(false);
                setAccountOpen(false);
              }}
              className="relative inline-flex items-center gap-1.5 px-2 sm:px-3 py-2 text-sm font-medium text-[#20252D] hover:bg-[#F5F6F8] rounded"
              aria-label="Saved products"
            >
              <Bookmark className="w-4 h-4 text-[#697586]" />
              <span className="hidden lg:inline">Saved</span>
              {(trackedData?.items?.length ?? 0) > 0 && (
                <span className="px-1.5 bg-[#2457D6] text-white text-[11px] font-bold rounded-full">
                  {trackedData?.items?.length}
                </span>
              )}
            </button>

            {savedOpen && (
              <div className="absolute right-16 top-12 w-80 bg-white border border-[#E4E7EC] rounded shadow-lg z-50 p-3.5 text-xs">
                <div className="flex items-center justify-between mb-2">
                  <span className="font-bold text-[#20252D] text-sm">Saved Watchlist</span>
                  {(trackedData?.items?.length ?? 0) >= 2 && (
                    <Link
                      to={`/compare?ids=${trackedData!.items.slice(0, 3).map((i: any) => i.product_id).join(",")}`}
                      onClick={() => setSavedOpen(false)}
                      className="text-[#2457D6] font-semibold hover:underline inline-flex items-center gap-1"
                    >
                      <GitCompare className="w-3.5 h-3.5" /> Compare Saved
                    </Link>
                  )}
                </div>
                {!trackedData?.items?.length ? (
                  <p className="text-[#697586]">No saved products yet. Track products from Compare Prices.</p>
                ) : (
                  <div className="space-y-2 max-h-72 overflow-y-auto">
                    {trackedData.items.map((item: any) => (
                      <Link
                        key={item.id}
                        to={`/price-comparison?product_id=${item.product_id}`}
                        onClick={() => setSavedOpen(false)}
                        className="block p-2.5 rounded border border-[#E4E7EC] hover:bg-[#F5F6F8]"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="font-semibold text-[#20252D] line-clamp-1">{item.product_name}</div>
                          {item.target_met && (
                            <span className="px-1.5 py-0.5 text-[10px] font-bold bg-[#198754] text-white rounded shrink-0">
                              Target Hit
                            </span>
                          )}
                        </div>
                        <div className="mt-1 flex items-center justify-between text-[#697586]">
                          <span>
                            {item.current_lowest_price != null
                              ? `${item.currency || "INR"} ${item.current_lowest_price.toLocaleString()}`
                              : "Price pending"}
                          </span>
                          <span>
                            Target: {item.target_price ? item.target_price.toLocaleString() : "Alert"}
                          </span>
                          {item.average_rating != null && (
                            <span className="inline-flex items-center gap-0.5 text-[#198754] font-semibold">
                              {item.average_rating} <Star className="w-3 h-3 fill-[#198754]" />
                            </span>
                          )}
                        </div>
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                setNotifOpen((v) => !v);
                setSavedOpen(false);
                setAccountOpen(false);
              }}
              className="relative p-2.5 text-[#697586] hover:text-[#20252D] hover:bg-[#F5F6F8] rounded"
              aria-label="Notifications"
            >
              <Bell className="w-4.5 h-4.5" />
              {(notifData?.unread_count ?? 0) > 0 && (
                <span className="absolute top-1 right-1 w-4 h-4 text-[10px] font-bold bg-[#D94343] text-white rounded-full flex items-center justify-center">
                  {notifData?.unread_count}
                </span>
              )}
            </button>

            {notifOpen && (
              <div className="absolute right-8 top-11 w-80 bg-white border border-[#E4E7EC] rounded shadow-lg z-50 p-3 text-xs">
                <div className="font-semibold text-[#20252D] mb-2">Notifications</div>
                {!notifData?.items?.length ? (
                  <p className="text-[#697586] py-1">No price alerts or notifications recorded.</p>
                ) : (
                  <div className="space-y-2 max-h-60 overflow-y-auto">
                    {notifData.items.map((n: any) => (
                      <div key={n.id} className="p-2 rounded bg-[#F5F6F8] border border-[#E4E7EC] flex justify-between gap-2">
                        <span className={n.read_at ? "text-[#697586]" : "text-[#20252D] font-medium"}>{n.message}</span>
                        {!n.read_at && (
                          <button
                            type="button"
                            onClick={() => handleMarkRead(n.id)}
                            className="text-[#2457D6] hover:underline shrink-0"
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

            <button
              type="button"
              onClick={() => {
                setAccountOpen((v) => !v);
                setNotifOpen(false);
                setSavedOpen(false);
              }}
              className="inline-flex items-center gap-1 sm:gap-1.5 px-2 sm:px-3 py-2 border border-[#E4E7EC] rounded text-sm font-medium text-[#20252D] hover:bg-[#F5F6F8]"
            >
              <User className="w-4 h-4 text-[#2457D6]" />
              <span className="hidden sm:inline">Account</span>
              <ChevronDown className="w-4 h-4 text-[#697586]" />
            </button>

            {accountOpen && (
              <div className="absolute right-0 top-12 w-64 bg-white border border-[#E4E7EC] rounded shadow-lg z-50 py-1.5 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setBookmarkletOpen((v) => !v);
                    setAccountOpen(false);
                  }}
                  className="w-full text-left flex items-center gap-2 px-3 py-2 hover:bg-[#F5F6F8] text-[#20252D]"
                >
                  <GitCompare className="w-3.5 h-3.5 text-[#2457D6]" /> Browser Check Button
                </button>
                <div className="my-1 border-t border-[#E4E7EC]" />
                {isManager ? (
                  <>
                    <div className="px-3 py-1.5 text-[10px] uppercase tracking-wider font-semibold text-[#697586]">
                      App Manager Tools
                    </div>
                    <Link
                      to="/investigations"
                      onClick={() => setAccountOpen(false)}
                      className="flex items-center gap-2 px-3 py-2 hover:bg-[#F5F6F8] text-[#20252D]"
                    >
                      <ShieldAlert className="w-3.5 h-3.5 text-[#D94343]" /> Investigations
                    </Link>
                    <Link
                      to="/review-analyzer"
                      onClick={() => setAccountOpen(false)}
                      className="flex items-center gap-2 px-3 py-2 hover:bg-[#F5F6F8] text-[#20252D]"
                    >
                      <FileSearch className="w-3.5 h-3.5 text-[#2457D6]" /> Analyze Review
                    </Link>
                    <Link
                      to="/reviewer-intelligence"
                      onClick={() => setAccountOpen(false)}
                      className="flex items-center gap-2 px-3 py-2 hover:bg-[#F5F6F8] text-[#20252D]"
                    >
                      <User className="w-3.5 h-3.5 text-[#697586]" /> Reviewer Intelligence
                    </Link>
                    <Link
                      to="/reports"
                      onClick={() => setAccountOpen(false)}
                      className="flex items-center gap-2 px-3 py-2 hover:bg-[#F5F6F8] text-[#20252D]"
                    >
                      <FileBarChart className="w-3.5 h-3.5 text-[#697586]" /> Reports
                    </Link>
                    <Link
                      to="/data-sources"
                      onClick={() => setAccountOpen(false)}
                      className="flex items-center gap-2 px-3 py-2 hover:bg-[#F5F6F8] text-[#20252D]"
                    >
                      <Database className="w-3.5 h-3.5 text-[#697586]" /> Data Sources
                    </Link>
                    <div className="my-1 border-t border-[#E4E7EC]" />
                  </>
                ) : null}
                <Link
                  to="/settings"
                  onClick={() => setAccountOpen(false)}
                  className="flex items-center gap-2 px-3 py-2 hover:bg-[#F5F6F8] text-[#20252D]"
                >
                  <Settings className="w-3.5 h-3.5 text-[#697586]" /> {isManager ? "Settings & Account" : "Manager Sign In"}
                </Link>
              </div>
            )}
          </div>
        </div>

        {/* Secondary Navigation Strip */}
        <div className="bg-white border-t border-[#E4E7EC] hidden md:block">
          <div className="max-w-[1380px] mx-auto px-4 sm:px-6 flex items-center justify-between h-12 text-sm overflow-x-auto">
            <nav className="flex items-center gap-2 whitespace-nowrap">
              {SECONDARY_NAV.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={({ isActive }) =>
                    `px-4 py-3 font-semibold border-b-2 whitespace-nowrap transition-colors ${
                      isActive
                        ? "border-[#2457D6] text-[#2457D6]"
                        : "border-transparent text-[#697586] hover:text-[#20252D]"
                    }`
                  }
                >
                  {item.label}
                </NavLink>
              ))}
              {isManager && (
                <NavLink
                  to="/investigations"
                  className={({ isActive }) =>
                    `px-4 py-3 font-semibold border-b-2 whitespace-nowrap transition-colors ${
                      isActive
                        ? "border-[#2457D6] text-[#2457D6]"
                        : "border-transparent text-[#697586] hover:text-[#20252D]"
                    }`
                  }
                >
                  Investigations
                </NavLink>
              )}
            </nav>
            {isManager && (
              <div className="flex items-center gap-4 text-[#697586] whitespace-nowrap shrink-0 pl-4">
                <Link to="/review-analyzer" className="hover:text-[#2457D6]">
                  Analyze Review
                </Link>
                <Link to="/data-sources" className="hover:text-[#2457D6]">
                  Data Sources
                </Link>
                <Link to="/reports" className="hover:text-[#2457D6]">
                  Reports
                </Link>
              </div>
            )}
          </div>
        </div>

        {/* Mobile Search + Drawer */}
        {mobileMenuOpen && (
          <div className="md:hidden border-t border-[#E4E7EC] bg-white px-4 py-3 space-y-2 text-xs">
            <form onSubmit={handleSearchSubmit} className="flex gap-1.5 pb-2 border-b border-[#E4E7EC]">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search products, reviews..."
                className="flex-1 px-2.5 py-1.5 border border-[#E4E7EC] rounded"
              />
              <button type="submit" className="px-3 py-1.5 bg-[#2457D6] text-white font-semibold rounded">
                Go
              </button>
            </form>
            <div className="grid grid-cols-2 gap-1.5">
              {SECONDARY_NAV.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  onClick={() => setMobileMenuOpen(false)}
                  className={({ isActive }) =>
                    `px-2.5 py-2 rounded font-medium ${
                      isActive ? "bg-[#2457D6] text-white" : "bg-[#F5F6F8] text-[#20252D]"
                    }`
                  }
                >
                  {item.label}
                </NavLink>
              ))}
              {isManager && (
                <>
                  <Link
                    to="/investigations"
                    onClick={() => setMobileMenuOpen(false)}
                    className="px-2.5 py-2 rounded bg-[#F5F6F8] text-[#20252D] font-medium"
                  >
                    Investigations
                  </Link>
                  <Link
                    to="/review-analyzer"
                    onClick={() => setMobileMenuOpen(false)}
                    className="px-2.5 py-2 rounded bg-[#F5F6F8] text-[#20252D] font-medium"
                  >
                    Analyze Review
                  </Link>
                  <Link
                    to="/data-sources"
                    onClick={() => setMobileMenuOpen(false)}
                    className="px-2.5 py-2 rounded bg-[#F5F6F8] text-[#20252D] font-medium"
                  >
                    Data Sources
                  </Link>
                </>
              )}
            </div>
          </div>
        )}
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-[1380px] w-full mx-auto px-4 sm:px-6 py-5 pb-20">{children}</main>

      {/* Browser Quick-Check Bookmarklet Helper */}
      {bookmarkletOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white border border-[#E4E7EC] rounded max-w-lg w-full p-5 space-y-3 shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-[#20252D]">1-Click Browser Product Checker</h2>
              <button type="button" onClick={() => setBookmarkletOpen(false)} className="p-1 text-[#697586] hover:text-[#20252D]">
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-sm text-[#697586]">
              Save this bookmark in Chrome or Edge. Whenever you visit a product on Amazon, Flipkart, or Nykaa, click it to open OPINTRIA's cross-store price & review check automatically.
            </p>
            <div className="p-3 bg-[#F5F6F8] border border-[#E4E7EC] rounded text-xs break-all font-mono text-[#20252D]">
              {`javascript:(function(){window.open('${window.location.origin}/dashboard?q='+encodeURIComponent(location.href),'_blank');})();`}
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(
                    `javascript:(function(){window.open('${window.location.origin}/dashboard?q='+encodeURIComponent(location.href),'_blank');})();`
                  );
                  setBookmarkletCopied(true);
                  setTimeout(() => setBookmarkletCopied(false), 2000);
                }}
                className="btn-primary px-4 py-2 text-sm inline-flex items-center gap-1.5"
              >
                <Copy className="w-4 h-4" /> {bookmarkletCopied ? "Copied!" : "Copy Bookmarklet Code"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Floating Side-by-Side Comparison Bar (hidden on /compare itself) */}
      {compareIds.length > 0 && location.pathname !== "/compare" && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 bg-[#20252D] text-white px-4 py-2.5 rounded shadow-lg flex items-center justify-between gap-3 text-xs sm:text-sm border border-[#20252D] w-[calc(100%-1.5rem)] sm:w-auto max-w-lg">
          <span className="truncate">
            <strong>{compareIds.length}</strong> product{compareIds.length > 1 ? "s" : ""} selected
          </span>
          <div className="flex items-center gap-3 shrink-0">
            <Link
              to={`/compare?ids=${compareIds.join(",")}`}
              className="px-3 py-1.5 bg-[#2457D6] hover:bg-[#1D47B3] text-white rounded font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <GitCompare className="w-4 h-4" /> Compare Side-by-Side
            </Link>
            <button
              type="button"
              onClick={() => setCompareIds([])}
              className="text-xs text-gray-300 hover:text-white"
            >
              Clear
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
