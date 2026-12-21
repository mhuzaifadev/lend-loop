export const CATEGORIES = [
  "power_tools",
  "hand_tools",
  "garden",
  "kitchen",
  "camping",
  "cleaning",
  "ladders",
  "other",
] as const;

export type Category = (typeof CATEGORIES)[number];

export const CONDITIONS = [
  "like_new",
  "good",
  "fair",
  "well_used",
] as const;

export type Condition = (typeof CONDITIONS)[number];

export const CATEGORY_META: Record<
  Category,
  { label: string; bg: string; fg: string }
> = {
  power_tools: { label: "Power tools", bg: "#E8EDFF", fg: "#2D55FF" },
  hand_tools: { label: "Hand tools", bg: "#FFE8D9", fg: "#D9480F" },
  garden: { label: "Garden", bg: "#DDF5E3", fg: "#16803C" },
  kitchen: { label: "Kitchen", bg: "#FCE4EF", fg: "#C2255C" },
  camping: { label: "Camping", bg: "#ECE6FF", fg: "#6741D9" },
  cleaning: { label: "Cleaning", bg: "#DCF3F8", fg: "#0C7C92" },
  ladders: { label: "Ladders", bg: "#FFF0CF", fg: "#A15C00" },
  other: { label: "Other", bg: "#EEEEF1", fg: "#52525B" },
};

export const CONDITION_META: Record<
  Condition,
  { label: string; hint: string }
> = {
  like_new: { label: "Like new", hint: "Barely used" },
  good: { label: "Good", hint: "Works well" },
  fair: { label: "Fair", hint: "Some wear" },
  well_used: { label: "Well used", hint: "Still does the job" },
};

export function isCategory(value: string): value is Category {
  return (CATEGORIES as readonly string[]).includes(value);
}

export function isCondition(value: string): value is Condition {
  return (CONDITIONS as readonly string[]).includes(value);
}
