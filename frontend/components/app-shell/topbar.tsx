"use client";

import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import Link from "next/link";
import type { Route } from "next";
import {
  AlertTriangle,
  Bell,
  CheckCheck,
  CheckCircle2,
  ChevronDown,
  Command,
  Compass,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Search,
  Sparkles,
  Sun,
  UserCircle
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useCopilotStore } from "@/features/store/use-copilot-store";
import { useAuth } from "@/features/auth/auth-provider";
import { usePathname, useRouter } from "next/navigation";
import { Icon3D } from "@/components/ui/icon-3d";
import { navItems } from "./sidebar";

export function Topbar() {
  const router = useRouter();
  const pathname = usePathname();
  const { user, logout } = useAuth();
  const setMobileSidebarOpen = useCopilotStore((state) => state.setMobileSidebarOpen);
  const setCommandPaletteOpen = useCopilotStore((state) => state.setCommandPaletteOpen);
  const theme = useCopilotStore((state) => state.theme);
  const setTheme = useCopilotStore((state) => state.setTheme);
  const history = useCopilotStore((state) => state.history);
  const setActiveResponse = useCopilotStore((state) => state.setActiveResponse);
  const notificationsLastReadAt = useCopilotStore((state) => state.notificationsLastReadAt);
  const markNotificationsRead = useCopilotStore((state) => state.markNotificationsRead);
  const validationAlertsEnabled = useCopilotStore((state) => state.preferences?.validationAlerts ?? true);

  const signOut = async () => {
    await logout();
    router.replace("/login");
    router.refresh();
  };

  const currentPage = navItems.find((item) => pathname === item.href || pathname.startsWith(`${item.href}/`));
  const availableNavItems = navItems.filter((item) => !item.admin || user?.role === "admin");

  const notifications = history
    .slice()
    .reverse()
    .map((item, idx) => ({
      id: `${idx}-${item.query}`,
      title: item.insights.valid ? "SQL validated" : "Needs review",
      detail: item.query,
      valid: item.insights.valid,
      confidence: item.insights.confidence,
      response: item
    }));
  const unreadCount = notificationsLastReadAt === 0 && notifications.length > 0 ? notifications.length : 0;

  return (
    <header className="relative flex h-16 shrink-0 items-center gap-2 border-b border-slate-200/80 bg-white/85 px-3 backdrop-blur-xl dark:border-white/10 dark:bg-slate-950/80 sm:gap-3 sm:px-4 md:px-5">
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-cyan-400/40 to-transparent" />
      <Button variant="ghost" className="h-9 w-9 shrink-0 rounded-lg px-0 lg:hidden" onClick={() => setMobileSidebarOpen(true)} aria-label="Open menu">
        <Menu className="h-4 w-4" />
      </Button>
      <div className="hidden min-w-0 shrink-0 items-center gap-2.5 lg:flex">
        <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-cyan-400/25 bg-gradient-to-br from-cyan-500/15 to-indigo-500/15 text-cyan-700 dark:text-cyan-300">
          {(() => {
            const PageIcon = currentPage?.icon ?? LayoutDashboard;
            return <PageIcon className="h-4 w-4" />;
          })()}
        </span>
        <div className="min-w-0">
          <div className="text-[10px] font-medium uppercase tracking-[0.12em] text-slate-400 dark:text-slate-500">
            Workspace
          </div>
          <div className="max-w-44 truncate text-sm font-semibold leading-tight text-slate-950 dark:text-white">
            {currentPage?.label ?? "SQL Copilot"}
          </div>
        </div>
      </div>

      <div className="h-6 w-px shrink-0 bg-slate-200 dark:bg-white/10 hidden lg:block" />

      <div className="relative min-w-0 max-w-lg flex-1">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <Input
          className="h-9 cursor-pointer rounded-xl pl-9 pr-16 text-xs"
          placeholder="Search tables, queries, plans, commands"
          onFocus={() => setCommandPaletteOpen(true)}
          onClick={() => setCommandPaletteOpen(true)}
          aria-label="Open command search"
          readOnly
        />
        <kbd className="pointer-events-none absolute right-2.5 top-1/2 hidden -translate-y-1/2 items-center rounded-md border border-slate-300/80 bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-medium text-slate-600 dark:border-white/15 dark:bg-white/[0.06] dark:text-slate-300 sm:inline-flex">
          Ctrl K
        </kbd>
      </div>

      <div className="ml-auto flex shrink-0 items-center gap-1.5 sm:gap-2">
        <DropdownMenu.Root>
          <DropdownMenu.Trigger asChild>
            <Button variant="outline" className="hidden h-9 gap-1.5 rounded-xl px-2.5 text-xs md:inline-flex" aria-label="Jump to workspace page">
              <Compass className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-300" />
              <span className="hidden xl:inline">Jump</span>
              <ChevronDown className="h-3.5 w-3.5 opacity-65" />
            </Button>
          </DropdownMenu.Trigger>
          <DropdownMenu.Portal>
            <DropdownMenu.Content
              align="end"
              sideOffset={8}
              className="z-50 w-64 rounded-xl border border-slate-200/80 bg-white/95 p-2 shadow-2xl backdrop-blur-xl dark:border-white/10 dark:bg-slate-950/95"
            >
              <div className="px-2 pb-2 pt-1 text-[10px] font-semibold uppercase tracking-normal text-slate-500">
                Workspace
              </div>
              {availableNavItems.map((item) => {
                const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
                return (
                  <DropdownMenu.Item key={item.href} asChild>
                    <Link
                      href={item.href}
                      className={[
                        "group flex h-9 items-center gap-2.5 rounded-lg px-2 text-xs font-medium outline-none transition",
                        active
                          ? "bg-cyan-500/15 text-cyan-800 ring-1 ring-cyan-400/25 dark:text-cyan-100"
                          : "text-slate-600 hover:bg-slate-900/[0.06] hover:text-slate-950 focus:bg-slate-900/[0.06] dark:text-slate-300 dark:hover:bg-white/10 dark:hover:text-white dark:focus:bg-white/10"
                      ].join(" ")}
                      aria-current={active ? "page" : undefined}
                    >
                      <Icon3D icon={item.icon} tone={active ? item.tone : "slate"} size="xs" />
                      <span className="min-w-0 flex-1 truncate">{item.label}</span>
                    </Link>
                  </DropdownMenu.Item>
                );
              })}
            </DropdownMenu.Content>
          </DropdownMenu.Portal>
        </DropdownMenu.Root>

        <Button
          variant="outline"
          className="hidden h-9 gap-1.5 rounded-xl px-2.5 text-xs lg:inline-flex"
          onClick={() => setCommandPaletteOpen(true)}
          title="Command palette (Ctrl+K)"
        >
          <Command className="h-3.5 w-3.5" />
          <span className="hidden xl:inline">Command</span>
        </Button>

        <Button
          variant="outline"
          className="h-9 w-9 rounded-xl px-0"
          onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
          aria-label="Toggle theme"
          title={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
        >
          {theme === "dark" ? <Sun className="h-4 w-4 text-amber-300" /> : <Moon className="h-4 w-4 text-indigo-600" />}
        </Button>

        <DropdownMenu.Root onOpenChange={(open) => { if (open && unreadCount > 0) markNotificationsRead(); }}>
          <DropdownMenu.Trigger asChild>
            <Button variant="outline" className="relative hidden h-9 w-9 rounded-xl px-0 xl:inline-flex" aria-label="Notifications" title="Workspace activity & alerts">
              <Bell className="h-4 w-4" />
              {unreadCount > 0 && validationAlertsEnabled ? (
                <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-cyan-400 ring-2 ring-white dark:ring-slate-950" />
              ) : null}
            </Button>
          </DropdownMenu.Trigger>
          <DropdownMenu.Portal>
            <DropdownMenu.Content
              align="end"
              sideOffset={8}
              className="z-50 w-80 rounded-xl border border-slate-200/80 bg-white/95 p-2 shadow-2xl backdrop-blur-xl dark:border-white/10 dark:bg-slate-950/95"
            >
              <div className="flex items-center justify-between border-b border-slate-200/80 px-2 pb-2 pt-1 dark:border-white/10">
                <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">Recent activity</span>
                <button
                  type="button"
                  onClick={markNotificationsRead}
                  className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] text-cyan-700 hover:bg-cyan-500/10 dark:text-cyan-200"
                >
                  <CheckCheck className="h-3 w-3" />
                  Mark read
                </button>
              </div>
              <div className="mt-1.5 max-h-72 space-y-1 overflow-y-auto scrollbar-thin">
                {notifications.length ? (
                  notifications.map((note) => (
                    <DropdownMenu.Item key={note.id} asChild>
                      <button
                        type="button"
                        onClick={() => {
                          setActiveResponse(note.response);
                          router.push("/copilot" as Route);
                        }}
                        className="flex w-full items-start gap-2.5 rounded-lg p-2 text-left text-xs transition hover:bg-slate-900/[0.06] focus:bg-slate-900/[0.06] focus:outline-none dark:hover:bg-white/10 dark:focus:bg-white/10"
                      >
                        {note.valid ? (
                          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500 dark:text-emerald-300" />
                        ) : (
                          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500 dark:text-amber-300" />
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2 font-medium text-slate-950 dark:text-white">
                            <span>{note.title}</span>
                            <span className="text-[10px] text-slate-500">{note.confidence}%</span>
                          </div>
                          <div className="mt-0.5 line-clamp-1 text-slate-600 dark:text-slate-400">{note.detail}</div>
                        </div>
                      </button>
                    </DropdownMenu.Item>
                  ))
                ) : (
                  <div className="flex flex-col items-center justify-center px-3 py-6 text-center text-xs text-slate-500">
                    <Sparkles className="mb-1.5 h-4 w-4 text-cyan-500" />
                    No recent query alerts yet. Ask a question in SQL Copilot to see activity here.
                  </div>
                )}
              </div>
              <div className="mt-1.5 border-t border-slate-200/80 pt-1.5 dark:border-white/10">
                <DropdownMenu.Item asChild>
                  <Link
                    href="/settings"
                    className="block rounded-md px-2 py-1.5 text-center text-xs font-medium text-cyan-700 transition hover:bg-cyan-500/10 dark:text-cyan-200"
                  >
                    Notification preferences
                  </Link>
                </DropdownMenu.Item>
              </div>
            </DropdownMenu.Content>
          </DropdownMenu.Portal>
        </DropdownMenu.Root>

        <div className="hidden min-w-0 items-center gap-2 rounded-xl border border-slate-200/80 bg-slate-50/90 px-2.5 py-1 dark:border-white/10 dark:bg-white/[0.04] 2xl:flex">
          <UserCircle className="h-4 w-4 shrink-0 text-cyan-600 dark:text-cyan-300" />
          <div className="min-w-0">
            <div className="max-w-44 truncate text-xs font-semibold leading-tight text-slate-950 dark:text-white">{user?.name}</div>
            <div className="text-[10px] font-medium uppercase tracking-wide text-slate-500">{user?.role}</div>
          </div>
        </div>

        <Button variant="outline" className="h-9 w-9 rounded-xl px-0" onClick={signOut} aria-label="Sign out" title="Sign out">
          <LogOut className="h-4 w-4" />
        </Button>
      </div>
    </header>
  );
}
