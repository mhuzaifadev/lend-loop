"use client";

import type { ReactNode } from "react";
import { StoreUserContext, useStoreUser } from "./useStoreUser";

export function StoreUser({ children }: { children: ReactNode }) {
  const state = useStoreUser();
  return (
    <StoreUserContext.Provider value={state}>{children}</StoreUserContext.Provider>
  );
}
