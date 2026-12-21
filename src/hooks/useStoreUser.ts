"use client";

import { useConvexAuth, useMutation, useQuery } from "convex/react";
import { createContext, useContext, useEffect, useRef, useState } from "react";
import { api } from "../../convex/_generated/api";

type StoreUserState = {
  isReady: boolean;
};

export const StoreUserContext = createContext<StoreUserState>({ isReady: false });

export function useStoreUser(): StoreUserState {
  const { isAuthenticated } = useConvexAuth();
  const ensureMe = useMutation(api.users.ensureMe);
  const [isReady, setIsReady] = useState(false);
  const started = useRef(false);

  useEffect(() => {
    if (!isAuthenticated) {
      started.current = false;
      return;
    }
    if (started.current) {
      return;
    }
    started.current = true;
    void ensureMe({})
      .then(() => {
        setIsReady(true);
      })
      .catch(() => {
        started.current = false;
      });
  }, [ensureMe, isAuthenticated]);

  return { isReady: isAuthenticated && isReady };
}

export function useStoreUserReady(): boolean {
  return useContext(StoreUserContext).isReady;
}

export function useMe() {
  const isReady = useStoreUserReady();
  return useQuery(api.users.me, isReady ? {} : "skip");
}
