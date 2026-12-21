"use client";

import { UserButton, useUser } from "@clerk/nextjs";
import { useMe } from "@/hooks/useStoreUser";

export function AccountButton({ showName }: { showName: boolean }) {
  const { user } = useUser();
  const me = useMe();
  const name = me?.displayName ?? user?.fullName ?? user?.firstName ?? "Neighbor";
  const roleLabel = me?.role === "admin" ? "Admin" : "Neighbor";

  return (
    <div
      className={
        showName
          ? "flex h-11 items-center gap-2.5 rounded-full border border-line bg-surface py-0 pr-3.5 pl-1 max-[1179px]:px-1"
          : "flex items-center"
      }
    >
      <UserButton
        appearance={{
          elements: {
            avatarBox: "size-9",
          },
        }}
      />
      {showName ? (
        <span className="text-left text-[13px] leading-[1.15] max-[1179px]:hidden">
          <b className="block font-semibold">{name}</b>
          <span className="text-xs text-muted">{roleLabel}</span>
        </span>
      ) : null}
    </div>
  );
}
