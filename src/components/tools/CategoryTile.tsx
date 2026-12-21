import {
  CookingPot,
  Drill,
  Hammer,
  Package,
  Shovel,
  SprayCan,
  Tent,
} from "lucide-react";
import { CATEGORY_META, type Category } from "@/lib/categories";
import { cn } from "@/lib/utils";
import { LadderIcon } from "./LadderIcon";

const SIZES = {
  sm: { box: "size-10 rounded-xl", icon: 18 },
  md: { box: "size-12 rounded-[14px]", icon: 20 },
  lg: { box: "size-16 rounded-[18px]", icon: 26 },
  xl: { box: "size-[88px] rounded-3xl", icon: 34 },
} as const;

function CategoryGlyph({
  category,
  size,
}: {
  category: Category;
  size: number;
}) {
  switch (category) {
    case "power_tools":
      return <Drill size={size} />;
    case "hand_tools":
      return <Hammer size={size} />;
    case "garden":
      return <Shovel size={size} />;
    case "kitchen":
      return <CookingPot size={size} />;
    case "camping":
      return <Tent size={size} />;
    case "cleaning":
      return <SprayCan size={size} />;
    case "ladders":
      return <LadderIcon size={size} />;
    case "other":
      return <Package size={size} />;
    default: {
      const exhaustive: never = category;
      return exhaustive;
    }
  }
}

export function CategoryTile({
  category,
  size = "md",
  muted = false,
}: {
  category: Category;
  size?: keyof typeof SIZES;
  muted?: boolean;
}) {
  const meta = CATEGORY_META[category];
  const dims = SIZES[size];
  return (
    <span
      className={cn(
        "grid shrink-0 place-items-center",
        dims.box,
        muted && "opacity-55 grayscale",
      )}
      style={{ background: meta.bg, color: meta.fg }}
    >
      <CategoryGlyph category={category} size={dims.icon} />
    </span>
  );
}
