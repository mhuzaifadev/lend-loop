"use client";

import { useConvexConnectionState } from "convex/react";
import { useEffect, useState } from "react";

const DISCONNECT_NOTICE_MS = 5000;

export function ConnectionNotice() {
  const { isWebSocketConnected } = useConvexConnectionState();
  const [show, setShow] = useState(false);

  useEffect(() => {
    if (isWebSocketConnected) {
      const reset = window.setTimeout(() => {
        setShow(false);
      }, 0);
      return () => window.clearTimeout(reset);
    }
    const timer = window.setTimeout(() => {
      setShow(true);
    }, DISCONNECT_NOTICE_MS);
    return () => window.clearTimeout(timer);
  }, [isWebSocketConnected]);

  if (!show || isWebSocketConnected) {
    return null;
  }

  return (
    <p
      role="status"
      className="bg-wait-bg px-4 py-2 text-center text-[13px] font-[550] text-wait"
    >
      Reconnecting…
    </p>
  );
}
