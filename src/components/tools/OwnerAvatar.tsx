export function OwnerAvatar({
  name,
  size = "md",
}: {
  name: string;
  size?: "sm" | "md";
}) {
  const initial = name.trim().slice(0, 1).toUpperCase() || "N";
  return (
    <span
      className={
        size === "sm"
          ? "grid size-7 shrink-0 place-items-center rounded-full bg-sunken text-[11px] font-[650]"
          : "grid size-9 shrink-0 place-items-center rounded-full bg-sunken text-[13px] font-[650]"
      }
      aria-hidden
    >
      {initial}
    </span>
  );
}
