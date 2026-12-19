"use client";

import { createContext, Fragment, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type React from "react";
import { usePathname, useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import type { AuthUser } from "@/features/api/types";
import { AUTH_REQUIRED_EVENT, getCurrentUser, logout as logoutRequest } from "@/features/api/client";
import { useCopilotStore } from "@/features/store/use-copilot-store";
import { useToastStore } from "@/features/store/use-toast-store";

type AuthContextValue = {
  user?: AuthUser;
  loading: boolean;
  setUser: (user?: AuthUser) => void;
  refresh: () => Promise<void>;
  logout: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);
const publicRoutes = ["/login", "/signup", "/forgot-password", "/reset-password"];

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [user, setUserState] = useState<AuthUser>();
  const [loading, setLoading] = useState(true);
  const identity = useRef<string | undefined>(undefined);
  const requestSequence = useRef(0);
  const signingOut = useRef(false);
  const channel = useRef<BroadcastChannel | undefined>(undefined);
  const isPublic = publicRoutes.some((route) => pathname === route || pathname.startsWith(`${route}/`));

  const applyUser = useCallback((nextUser?: AuthUser, expiresAt?: string) => {
    const nextIdentity = nextUser ? `${nextUser.id}:${nextUser.role}:${expiresAt ?? "new-login"}` : undefined;
    if (identity.current !== nextIdentity || !nextUser) {
      // Clear schema/admin/metrics caches as well as conversation state before
      // exposing the next identity to any workspace component.
      identity.current = nextIdentity;
      void queryClient.cancelQueries();
      queryClient.clear();
      useCopilotStore.getState().activateWorkspace(nextIdentity);
      useToastStore.getState().clearToasts();
    }
    setUserState(nextUser);
  }, [queryClient]);

  const setUser = useCallback((nextUser?: AuthUser) => {
    requestSequence.current += 1;
    applyUser(nextUser);
    channel.current?.postMessage("session-changed");
  }, [applyUser]);

  const refresh = useCallback(async () => {
    if (signingOut.current) return;
    const sequence = ++requestSequence.current;
    try {
      const response = await getCurrentUser();
      if (sequence === requestSequence.current) applyUser(response.user, response.expires_at);
    } catch {
      if (sequence === requestSequence.current) applyUser(undefined);
    } finally {
      if (sequence === requestSequence.current) setLoading(false);
    }
  }, [applyUser]);

  useEffect(() => {
    if (isPublic) {
      setLoading(false);
      return;
    }
    void refresh();
  }, [isPublic, pathname, refresh]);

  useEffect(() => {
    const invalidate = () => {
      requestSequence.current += 1;
      applyUser(undefined);
    };
    const revalidate = () => {
      if (signingOut.current || document.visibilityState === "hidden") return;
      setLoading(true);
      void refresh();
    };
    const unauthorized = (event: Event) => {
      if ((event as CustomEvent<number>).detail !== useCopilotStore.getState().workspaceEpoch) return;
      invalidate();
      setLoading(false);
    };
    if (typeof BroadcastChannel !== "undefined") {
      const connection = new BroadcastChannel("sql-copilot-auth");
      channel.current = connection;
      connection.onmessage = (event) => {
        if (event.data !== "session-changed") return;
        invalidate();
        revalidate();
      };
    }
    window.addEventListener(AUTH_REQUIRED_EVENT, unauthorized);
    window.addEventListener("focus", revalidate);
    document.addEventListener("visibilitychange", revalidate);
    window.addEventListener("pageshow", revalidate);
    return () => {
      channel.current?.close();
      channel.current = undefined;
      window.removeEventListener(AUTH_REQUIRED_EVENT, unauthorized);
      window.removeEventListener("focus", revalidate);
      document.removeEventListener("visibilitychange", revalidate);
      window.removeEventListener("pageshow", revalidate);
    };
  }, [applyUser, refresh]);

  const logout = useCallback(async () => {
    signingOut.current = true;
    setLoading(true);
    setUser(undefined);
    try {
      await logoutRequest();
    } finally {
      signingOut.current = false;
      setLoading(false);
      channel.current?.postMessage("session-changed");
    }
  }, [setUser]);

  useEffect(() => {
    if (!isPublic && !loading && !user) {
      router.replace(`/login?next=${encodeURIComponent(pathname)}`);
    }
  }, [isPublic, loading, pathname, router, user]);

  const value = useMemo(
    () => ({ user, loading, setUser, refresh, logout }),
    [user, loading, setUser, refresh, logout]
  );

  return (
    <AuthContext.Provider value={value}>
      {!isPublic && (loading || !user) ? (
        <div role="status" className="flex min-h-dvh items-center justify-center bg-slate-950 text-sm text-slate-400">
          Checking your session...
        </div>
      ) : (
        <Fragment key={identity.current ?? "signed-out"}>{children}</Fragment>
      )}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside AuthProvider");
  return context;
}
