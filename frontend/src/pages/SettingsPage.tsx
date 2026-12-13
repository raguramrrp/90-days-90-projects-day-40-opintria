import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch, getAuthToken, setAuthToken } from "../api/client";

export function SettingsPage() {
  const queryClient = useQueryClient();
  const [email, setEmail] = useState("analyst@opintria.com");
  const [password, setPassword] = useState("");
  const [authMsg, setAuthMsg] = useState<string | null>(null);
  const [token, setTokenState] = useState<string | null>(getAuthToken());

  const { data } = useQuery({
    queryKey: ["settings-info"],
    queryFn: () => apiFetch<any>("/settings"),
  });

  const { data: me } = useQuery({
    queryKey: ["auth-me", token],
    queryFn: () => apiFetch<any>("/auth/me"),
    enabled: Boolean(token),
  });

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthMsg(null);
    try {
      const res = await apiFetch<any>("/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });
      setAuthToken(res.access_token);
      setTokenState(res.access_token);
      setPassword("");
      setAuthMsg(`Signed in as ${res.user.email} (${res.user.role}).`);
    } catch (err) {
      setAuthMsg((err as Error).message);
    }
  };

  const handleLogout = () => {
    setAuthToken(null);
    setTokenState(null);
    setAuthMsg("Signed out.");
  };

  const handlePurge = async () => {
    if (!window.confirm("Delete all stored reviews and predictions from the local database?")) return;
    await apiFetch("/settings/purge-reviews?confirm=true", { method: "DELETE" });
    queryClient.invalidateQueries();
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-[#0F172A]">Settings & Model Governance</h1>
        <p className="text-xs text-slate-500 mt-0.5">
          Manage analyst authentication, ML model evaluation records, and data retention controls
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="card-surface p-5 space-y-3 text-xs">
          <h2 className="text-sm font-semibold text-slate-900">Analyst Session</h2>
          {me ? (
            <div className="space-y-2">
              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded text-emerald-800">
                Signed in as <strong>{me.name}</strong> ({me.email}) — Role: <strong>{me.role}</strong>
              </div>
              <button
                type="button"
                onClick={handleLogout}
                className="px-3 py-1.5 border border-slate-200 rounded hover:bg-slate-50 font-medium"
              >
                Sign Out
              </button>
            </div>
          ) : (
            <form onSubmit={handleLogin} className="space-y-2.5">
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Email"
                className="w-full px-3 py-1.5 border border-slate-200 rounded-md"
              />
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Password"
                className="w-full px-3 py-1.5 border border-slate-200 rounded-md"
              />
              <button
                type="submit"
                className="px-4 py-1.5 bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-semibold rounded-md"
              >
                Sign In
              </button>
            </form>
          )}
          {authMsg && <div className="text-slate-600">{authMsg}</div>}
        </div>

        <div className="card-surface p-5 space-y-3 text-xs">
          <h2 className="text-sm font-semibold text-slate-900">System & Retention Controls</h2>
          {data && (
            <div className="space-y-1.5 text-slate-700">
              <div>Environment: <strong>{data.environment}</strong></div>
              <div>Database Backend: <strong>{data.database_backend}</strong></div>
              <div>Max Upload Size: <strong>{data.max_upload_size_mb} MB</strong></div>
              <div>
                Stored Records: <strong>{data.stored_records.reviews}</strong> reviews ·{" "}
                <strong>{data.stored_records.products}</strong> products
              </div>
            </div>
          )}
          <div className="pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={handlePurge}
              className="px-3 py-1.5 bg-red-50 text-red-700 border border-red-200 rounded hover:bg-red-100 font-medium"
            >
              Purge Stored Reviews
            </button>
          </div>
        </div>
      </div>

      {/* Model Versions */}
      <div className="card-surface p-5 space-y-3">
        <h2 className="text-sm font-semibold text-slate-900">ML Model Evaluation History</h2>
        {!data?.model_versions?.length ? (
          <p className="text-xs text-slate-500">No trained ML model version logged in database yet. Run scripts/train_ml.py.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 pr-3">Model</th>
                  <th className="py-2 px-2">Version</th>
                  <th className="py-2 px-2">Dataset Reference</th>
                  <th className="py-2 px-2">Accuracy</th>
                  <th className="py-2 px-2">Precision</th>
                  <th className="py-2 px-2">Recall</th>
                  <th className="py-2 px-2">F1</th>
                  <th className="py-2 pl-2">ROC-AUC</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.model_versions.map((mv: any) => (
                  <tr key={mv.id}>
                    <td className="py-2 pr-3 font-semibold text-slate-900">{mv.model_name}</td>
                    <td className="py-2 px-2">{mv.version}</td>
                    <td className="py-2 px-2 text-slate-600">{mv.training_dataset_reference}</td>
                    <td className="py-2 px-2">{mv.evaluation_metrics.accuracy ?? "N/A"}</td>
                    <td className="py-2 px-2">{mv.evaluation_metrics.precision ?? "N/A"}</td>
                    <td className="py-2 px-2">{mv.evaluation_metrics.recall ?? "N/A"}</td>
                    <td className="py-2 px-2 font-semibold text-[#2563EB]">{mv.evaluation_metrics.f1 ?? "N/A"}</td>
                    <td className="py-2 pl-2">{mv.evaluation_metrics.roc_auc ?? "N/A"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
