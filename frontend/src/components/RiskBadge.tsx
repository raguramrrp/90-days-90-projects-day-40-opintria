interface RiskBadgeProps {
  score: number;
  category?: string;
}

export function RiskScoreBadge({ score }: { score: number }) {
  const style =
    score >= 60
      ? "bg-red-50 text-red-700 border-red-200"
      : score >= 30
        ? "bg-amber-50 text-amber-700 border-amber-200"
        : "bg-emerald-50 text-emerald-700 border-emerald-200";

  return (
    <span className={`inline-flex items-center px-2 py-0.5 text-xs font-semibold border rounded ${style}`}>
      {Math.round(score)} /100
    </span>
  );
}

export function RiskStatusDot({ score, category }: RiskBadgeProps) {
  const isHigh = score >= 60;
  const isMed = score >= 30 && score < 60;
  const dot = isHigh ? "bg-red-500" : isMed ? "bg-amber-500" : "bg-emerald-500";
  const label = category || (isHigh ? "Suspicious" : isMed ? "Review" : "Genuine");

  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700">
      <span className={`w-2 h-2 rounded-full ${dot}`} />
      {label}
    </span>
  );
}
