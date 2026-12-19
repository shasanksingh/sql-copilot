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
  addResponse: (response: CopilotResponse) => void;
  setActiveResponse: (response?: CopilotResponse) => void;
  deleteResponse: (index: number) => void;
  clearHistory: () => void;
  togglePinQuery: (item: PinnedQuery) => void;
  updatePreferences: (patch: Partial<WorkspacePreferences>) => void;
  resetPreferences: () => void;
  markNotificationsRead: () => void;
};

export const useCopilotStore = create<CopilotState>()(
  persist(
    (set) => ({
      sidebarCollapsed: false,
      mobileSidebarOpen: false,
      commandPaletteOpen: false,
      theme: "dark",
      history: [],
      pinnedQueries: [],
      preferences: defaultWorkspacePreferences,
      notificationsLastReadAt: 0,
      setSidebarCollapsed: (value) => set({ sidebarCollapsed: value }),
      setMobileSidebarOpen: (value) => set({ mobileSidebarOpen: value }),
      setCommandPaletteOpen: (value) => set({ commandPaletteOpen: value }),
      setTheme: (theme) => set({ theme }),
      addResponse: (response) =>
        set((state) => ({
          history: [...state.history, response].slice(-6),
          activeResponse: response
        })),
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
      partialize: (state) => ({
        sidebarCollapsed: state.sidebarCollapsed,
        theme: state.theme,
        history: state.history,
        pinnedQueries: state.pinnedQueries,
        activeResponse: state.activeResponse,
        preferences: state.preferences,
        notificationsLastReadAt: state.notificationsLastReadAt
      })
    }
  )
);
