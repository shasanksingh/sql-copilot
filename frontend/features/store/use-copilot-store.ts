"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { CopilotResponse } from "@/features/api/types";

type ThemeMode = "dark" | "light";

export type PinnedQuery = {
  query: string;
  sql: string;
  confidence: number;
};

export type WorkspacePreferences = {
  confidenceThreshold: number;
  validationStrictness: "low" | "medium" | "high";
  requireJoinExplanation: boolean;
  clarificationMode: boolean;
  tableContextPriority: "balanced" | "precision" | "coverage";
  relationshipContextPriority: "balanced" | "direct" | "multi-hop";
  smartContextSelection: boolean;
  validationAlerts: boolean;
  schemaRequestUpdates: boolean;
  auditLogCapture: boolean;
};

export const defaultWorkspacePreferences: WorkspacePreferences = {
  confidenceThreshold: 70,
  validationStrictness: "high",
  requireJoinExplanation: true,
  clarificationMode: true,
  tableContextPriority: "balanced",
  relationshipContextPriority: "balanced",
  smartContextSelection: true,
  validationAlerts: true,
  schemaRequestUpdates: true,
  auditLogCapture: true
};

type CopilotState = {
  workspaceIdentity?: string;
  workspaceEpoch: number;
  sidebarCollapsed: boolean;
  mobileSidebarOpen: boolean;
  commandPaletteOpen: boolean;
  theme: ThemeMode;
  history: CopilotResponse[];
  pinnedQueries: PinnedQuery[];
  activeResponse?: CopilotResponse;
  preferences: WorkspacePreferences;
  notificationsLastReadAt: number;
  setSidebarCollapsed: (value: boolean) => void;
  setMobileSidebarOpen: (value: boolean) => void;
  setCommandPaletteOpen: (value: boolean) => void;
  setTheme: (theme: ThemeMode) => void;
  activateWorkspace: (identity?: string) => void;
  addResponse: (response: CopilotResponse, expectedEpoch: number) => void;
  setActiveResponse: (response?: CopilotResponse) => void;
  deleteResponse: (index: number) => void;
  clearHistory: () => void;
  togglePinQuery: (item: PinnedQuery) => void;
  updatePreferences: (patch: Partial<WorkspacePreferences>) => void;
  resetPreferences: () => void;
  markNotificationsRead: () => void;
};

const WORKSPACE_STORAGE_KEY = "sql-copilot-session-workspace";

function emptyWorkspace() {
  return {
    history: [] as CopilotResponse[],
    pinnedQueries: [] as PinnedQuery[],
    activeResponse: undefined as CopilotResponse | undefined,
    preferences: { ...defaultWorkspacePreferences },
    notificationsLastReadAt: 0,
    mobileSidebarOpen: false,
    commandPaletteOpen: false
  };
}

function restoreWorkspace(identity?: string) {
  const empty = emptyWorkspace();
  if (typeof window === "undefined") return empty;
  try {
    const saved = JSON.parse(window.sessionStorage.getItem(WORKSPACE_STORAGE_KEY) ?? "null");
    if (identity && saved?.identity === identity) {
      return {
        ...empty,
        history: Array.isArray(saved.history) ? saved.history.slice(-6) : [],
        pinnedQueries: Array.isArray(saved.pinnedQueries) ? saved.pinnedQueries.slice(0, 12) : [],
        activeResponse: saved.activeResponse,
        preferences: { ...defaultWorkspacePreferences, ...saved.preferences },
        notificationsLastReadAt: Number(saved.notificationsLastReadAt) || 0
      };
    }
    window.sessionStorage.removeItem(WORKSPACE_STORAGE_KEY);
  } catch {
    // Storage may be unavailable; an empty in-memory workspace is safe.
  }
  return empty;
}

function shellPreferences(persisted: unknown) {
  const saved = persisted as Partial<CopilotState> | undefined;
  return {
    theme: saved?.theme === "light" ? "light" as const : "dark" as const,
    sidebarCollapsed: saved?.sidebarCollapsed === true
  };
}

export const useCopilotStore = create<CopilotState>()(
  persist(
    (set, get) => ({
      workspaceEpoch: 0,
      sidebarCollapsed: false,
      mobileSidebarOpen: false,
      commandPaletteOpen: false,
      theme: "dark",
      history: [],
      pinnedQueries: [],
      preferences: defaultWorkspacePreferences,
      notificationsLastReadAt: 0,
      activateWorkspace: (identity) => {
        if (get().workspaceIdentity === identity && identity !== undefined) return;
        const restored = restoreWorkspace(identity);
        set((state) => ({
          ...restored,
          workspaceIdentity: identity,
          workspaceEpoch: state.workspaceEpoch + 1
        }));
      },
      setSidebarCollapsed: (value) => set({ sidebarCollapsed: value }),
      setMobileSidebarOpen: (value) => set({ mobileSidebarOpen: value }),
      setCommandPaletteOpen: (value) => set({ commandPaletteOpen: value }),
      setTheme: (theme) => set({ theme }),
      addResponse: (response, expectedEpoch) =>
        set((state) => state.workspaceIdentity && state.workspaceEpoch === expectedEpoch ? ({
          history: [...state.history, response].slice(-6),
          activeResponse: response
        }) : state),
      setActiveResponse: (response) => set({ activeResponse: response }),
      deleteResponse: (index) =>
        set((state) => {
          const nextHistory = state.history.filter((_, itemIndex) => itemIndex !== index);
          return {
            history: nextHistory,
            activeResponse: nextHistory.includes(state.activeResponse as CopilotResponse)
              ? state.activeResponse
              : nextHistory.at(-1)
          };
        }),
      clearHistory: () => set({ history: [], activeResponse: undefined }),
      togglePinQuery: (item) =>
        set((state) => {
          const exists = state.pinnedQueries.some((p) => p.query === item.query && p.sql === item.sql);
          return {
            pinnedQueries: exists
              ? state.pinnedQueries.filter((p) => !(p.query === item.query && p.sql === item.sql))
              : [item, ...state.pinnedQueries].slice(0, 12)
          };
        }),
      updatePreferences: (patch) =>
        set((state) => ({
          preferences: { ...state.preferences, ...patch }
        })),
      resetPreferences: () => set({ preferences: defaultWorkspacePreferences }),
      markNotificationsRead: () => set({ notificationsLastReadAt: Date.now() })
    }),
    {
      name: "sql-copilot-ui",
      version: 1,
      // Never migrate shared legacy chats into any account. Even a version-1
      // record is merged through the same explicit non-sensitive allowlist.
      migrate: (persisted) => shellPreferences(persisted),
      merge: (persisted, current) => ({ ...current, ...shellPreferences(persisted) }),
      partialize: (state) => ({
        sidebarCollapsed: state.sidebarCollapsed,
        theme: state.theme
      })
    }
  )
);

// Only the current tab's server-validated login may restore conversation data.
// Signing out or changing identity removes the one stored session workspace.
useCopilotStore.subscribe((state) => {
  if (typeof window === "undefined") return;
  try {
    if (!state.workspaceIdentity) {
      window.sessionStorage.removeItem(WORKSPACE_STORAGE_KEY);
      return;
    }
    window.sessionStorage.setItem(WORKSPACE_STORAGE_KEY, JSON.stringify({
      identity: state.workspaceIdentity,
      history: state.history,
      pinnedQueries: state.pinnedQueries,
      activeResponse: state.activeResponse,
      preferences: state.preferences,
      notificationsLastReadAt: state.notificationsLastReadAt
    }));
  } catch {
    // Quota/private-mode errors must not fall back to shared persistent storage.
  }
});
