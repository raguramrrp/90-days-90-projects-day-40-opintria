interface RiskBadgeProps {
  score: number;
  category?: string;
}

export function RiskScoreBadge({ score }: { score: number }) {
  const style =
    score >= 60
      ? "bg-[#D94343]/10 text-[#D94343] border-[#D94343]/30"
      : score >= 30
        ? "bg-[#E99A20]/10 text-[#B8740B] border-[#E99A20]/30"
        : "bg-[#198754]/10 text-[#198754] border-[#198754]/30";

  return (
    <span className={`inline-flex items-center px-2 py-0.5 text-[11px] font-semibold border rounded ${style}`}>
      Risk {Math.round(score)}/100
    </span>
  );
}

export function RiskStatusDot({ score, category }: RiskBadgeProps) {
  const isHigh = score >= 60;
  const isMed = score >= 30 && score < 60;
  const dot = isHigh ? "bg-[#D94343]" : isMed ? "bg-[#E99A20]" : "bg-[#198754]";
  const label = category || (isHigh ? "High Risk" : isMed ? "Pattern Check" : "Low Risk");

  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#20252D]">
      <span className={`w-2 h-2 rounded-full ${dot}`} />
      {label}
    </span>
  );
}
