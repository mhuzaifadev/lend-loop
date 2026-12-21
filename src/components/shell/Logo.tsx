import Link from "next/link";

export function Logo({ href = "/home" }: { href?: string }) {
  return (
    <Link
      href={href}
      aria-label="LendLoop home"
      className="flex items-center"
    >
      {/* Brand SVG copied from brand/lendloop-logo.svg */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/lendloop-logo.svg"
        alt="LendLoop"
        className="h-[34px] w-auto max-[743px]:h-[30px]"
      />
    </Link>
  );
}
