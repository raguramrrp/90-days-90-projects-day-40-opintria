import { Headphones, Laptop, Mouse, Package, Smartphone } from "lucide-react";

interface ProductVisualProps {
  imageUrl?: string | null;
  name: string;
  brand?: string;
  category?: string;
  className?: string;
}

export function ProductVisual({ imageUrl, name, brand, category, className = "h-44" }: ProductVisualProps) {
  if (imageUrl) {
    return (
      <div className={`bg-white border border-[#E4E7EC] rounded flex items-center justify-center overflow-hidden p-3 ${className}`}>
        <img src={imageUrl} alt={name} className="max-h-full max-w-full object-contain" />
      </div>
    );
  }

  const cat = (category || name).toLowerCase();
  const Icon =
    cat.includes("audio") || cat.includes("headphone")
      ? Headphones
      : cat.includes("phone") || cat.includes("galaxy") || cat.includes("mobile")
        ? Smartphone
        : cat.includes("mouse") || cat.includes("peripheral")
          ? Mouse
          : cat.includes("laptop")
            ? Laptop
            : Package;

  return (
    <div
      className={`bg-[#F8F9FB] border border-[#E4E7EC] rounded flex flex-col items-center justify-center p-4 text-center ${className}`}
    >
      <Icon className="w-10 h-10 text-[#697586] stroke-[1.5]" />
      {brand && <span className="mt-2 text-[11px] font-semibold uppercase tracking-wider text-[#697586]">{brand}</span>}
      <span className="text-[10px] text-[#697586] mt-0.5">No product photo provided by source</span>
    </div>
  );
}
