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
      queryClient.invalidateQueries({ queryKey: ["auth-me-nav"] });
    } catch (err) {
      setAuthMsg((err as Error).message);
    }
  };

  const handleLogout = () => {
    setAuthToken(null);
    setTokenState(null);
    setAuthMsg("Signed out.");
    queryClient.invalidateQueries({ queryKey: ["auth-me-nav"] });
  };

  const handlePurge = async () => {
    if (!window.confirm("Delete all stored reviews and predictions from the local database?")) return;
    await apiFetch("/settings/purge-reviews?confirm=true", { method: "DELETE" });
    queryClient.invalidateQueries();
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-[#20252D]">Account Settings & Model Governance</h1>
        <p className="text-xs text-[#697586] mt-0.5">
          Manage analyst authentication, ML model evaluation metrics, and data retention controls
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="surface-panel p-5 space-y-3 text-xs">
          <h2 className="text-sm font-bold text-[#20252D]">Analyst Session</h2>
          {me ? (
            <div className="space-y-2">
              <div className="p-3 bg-[#198754]/10 border border-[#198754]/25 rounded text-[#198754]">
                Signed in as <strong>{me.name}</strong> ({me.email}) — Role: <strong>{me.role}</strong>
              </div>
              <button type="button" onClick={handleLogout} className="btn-outline px-3 py-1.5">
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
                className="w-full px-3 py-1.5 border border-[#E4E7EC] rounded"
              />
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Password"
                className="w-full px-3 py-1.5 border border-[#E4E7EC] rounded"
              />
              <button type="submit" className="btn-primary px-4 py-1.5">
                Sign In
              </button>
            </form>
          )}
          {authMsg && <div className="text-[#697586]">{authMsg}</div>}
        </div>

        <div className="surface-panel p-5 space-y-3 text-xs">
          <h2 className="text-sm font-bold text-[#20252D]">System & Retention Controls</h2>
          {data && (
            <div className="space-y-1.5 text-[#20252D]">
              <div>Environment: <strong>{data.environment}</strong></div>
              <div>Database Backend: <strong>{data.database_backend}</strong></div>
              <div>Max Upload Size: <strong>{data.max_upload_size_mb} MB</strong></div>
              <div>
                Stored Records: <strong>{data.stored_records.reviews}</strong> reviews ·{" "}
                <strong>{data.stored_records.products}</strong> products
              </div>
            </div>
          )}
          <div className="pt-2 border-t border-[#E4E7EC]">
            <button
              type="button"
              onClick={handlePurge}
              className="px-3 py-1.5 bg-[#D94343]/10 text-[#D94343] border border-[#D94343]/30 rounded hover:bg-[#D94343]/20 font-medium"
            >
              Purge Stored Reviews
            </button>
          </div>
        </div>
      </div>

      <div className="surface-panel p-5 space-y-3">
        <h2 className="text-sm font-bold text-[#20252D]">ML Model Evaluation History</h2>
        {!data?.model_versions?.length ? (
          <p className="text-xs text-[#697586]">No trained ML model version logged yet. Run scripts/train_ml.py.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-[#E4E7EC] text-[#697586]">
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
              <tbody className="divide-y divide-[#E4E7EC]">
                {data.model_versions.map((mv: any) => (
                  <tr key={mv.id}>
                    <td className="py-2 pr-3 font-semibold text-[#20252D]">{mv.model_name}</td>
                    <td className="py-2 px-2">{mv.version}</td>
                    <td className="py-2 px-2 text-[#697586]">{mv.training_dataset_reference}</td>
                    <td className="py-2 px-2">{mv.evaluation_metrics.accuracy ?? "N/A"}</td>
                    <td className="py-2 px-2">{mv.evaluation_metrics.precision ?? "N/A"}</td>
                    <td className="py-2 px-2">{mv.evaluation_metrics.recall ?? "N/A"}</td>
                    <td className="py-2 px-2 font-semibold text-[#2457D6]">{mv.evaluation_metrics.f1 ?? "N/A"}</td>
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
