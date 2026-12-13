import { LucideIcon } from "lucide-react";
import { Link } from "react-router-dom";

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description: string;
  actionLabel?: string;
  actionTo?: string;
}

export function EmptyState({ icon: Icon, title, description, actionLabel, actionTo }: EmptyStateProps) {
  return (
    <div className="surface-panel p-8 text-center flex flex-col items-center justify-center">
      <div className="w-11 h-11 rounded bg-[#F5F6F8] border border-[#E4E7EC] text-[#697586] flex items-center justify-center mb-3">
        <Icon className="w-5 h-5" />
      </div>
      <h3 className="text-sm font-semibold text-[#20252D]">{title}</h3>
      <p className="text-xs text-[#697586] max-w-md mt-1 leading-relaxed">{description}</p>
      {actionLabel && actionTo && (
        <Link to={actionTo} className="mt-4 btn-primary px-3.5 py-2 text-xs">
          {actionLabel}
        </Link>
      )}
    </div>
  );
}
