"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { CopilotResponse } from "@/features/api/types";

type ThemeMode = "dark" | "light";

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
        activeResponse: state.activeResponse,
        preferences: state.preferences,
        notificationsLastReadAt: state.notificationsLastReadAt
      })
    }
  )
);
