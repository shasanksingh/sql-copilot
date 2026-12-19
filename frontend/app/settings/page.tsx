"use client";

import { useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Bell,
  BrainCircuit,
  CheckCircle2,
  CircleSlash,
  Database,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  LockKeyhole,
  MailCheck,
  Moon,
  RefreshCw,
  RotateCcw,
  ServerCog,
  ShieldCheck,
  ShieldQuestion,
  SlidersHorizontal,
  Sun,
  Zap
} from "lucide-react";
import { AppShell } from "@/components/app-shell/app-shell";
import { PageHeader } from "@/components/app-shell/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { configureEmail, configureProvider, getHealth, getRuntimeConfig, saveSecurityQuestion } from "@/features/api/client";
import { useAuth } from "@/features/auth/auth-provider";
import { useCopilotStore, type WorkspacePreferences } from "@/features/store/use-copilot-store";
import { useToastStore } from "@/features/store/use-toast-store";

const NVIDIA_DEFAULTS = {
  provider: "nvidia",
  model: "nvidia/nemotron-3.5-lightning-30b-a3b",
  baseUrl: "https://integrate.api.nvidia.com/v1",
  temperature: "1",
  topP: "0.95",
  maxTokens: "2048",
  maxRetries: "0",
  timeoutSeconds: "60"
};

type ProviderForm = typeof NVIDIA_DEFAULTS;

const PROVIDER_DEFAULTS: Record<string, Pick<ProviderForm, "model" | "baseUrl">> = {
  nvidia: {
    model: NVIDIA_DEFAULTS.model,
    baseUrl: NVIDIA_DEFAULTS.baseUrl
  },
  openai: {
    model: "",
    baseUrl: "https://api.openai.com/v1"
  },
  local: {
    model: "deterministic",
    baseUrl: ""
  }
};

const EMAIL_DEFAULTS = {
  backend: "smtp",
  host: "",
  port: "587",
  username: "",
  sender: "",
  useTls: true,
  useSsl: false,
  timeoutSeconds: "20",
  outboxDir: "",
  frontendOrigin: "http://127.0.0.1:4000",
  testRecipient: ""
};

const SECURITY_QUESTIONS = [
  "What city were you born in?",
  "What was the name of your first school?",
  "What was the name of your first pet?",
  "What is the name of a memorable childhood friend?"
];

const CONNECTION_TARGETS = [
  { id: "sqlite", label: "SQLite / backend/sql_agent_feedback.sqlite (Local Workspace)" },
  { id: "cloudflare", label: "Cloudflare Worker same-origin API" },
  { id: "postgresql", label: "PostgreSQL (Read-only adapter)" },
  { id: "mysql", label: "MySQL (Read-only adapter)" },
  { id: "sqlserver", label: "SQL Server (Read-only adapter)" }
] as const;

type EmailForm = typeof EMAIL_DEFAULTS;

export default function SettingsPage() {
  const { user, setUser } = useAuth();
  const theme = useCopilotStore((state) => state.theme);
  const setTheme = useCopilotStore((state) => state.setTheme);
  const preferences = useCopilotStore((state) => state.preferences);
  const updatePreferences = useCopilotStore((state) => state.updatePreferences);
  const resetPreferences = useCopilotStore((state) => state.resetPreferences);
  const pushToast = useToastStore((state) => state.pushToast);

  const queryClient = useQueryClient();
  const [form, setForm] = useState<ProviderForm>(NVIDIA_DEFAULTS);
  const [apiKey, setApiKey] = useState("");
  const [showApiKey, setShowApiKey] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [emailForm, setEmailForm] = useState<EmailForm>(EMAIL_DEFAULTS);
  const [smtpPassword, setSmtpPassword] = useState("");
  const [showSmtpPassword, setShowSmtpPassword] = useState(false);
  const [emailDirty, setEmailDirty] = useState(false);
  const [securityQuestion, setSecurityQuestion] = useState(SECURITY_QUESTIONS[0]);
  const [securityAnswer, setSecurityAnswer] = useState("");
  const [selectedConnection, setSelectedConnection] = useState<string>("sqlite");
  const [connectionCheck, setConnectionCheck] = useState<{ ok: boolean; message: string } | null>(null);

  const runtimeQuery = useQuery({
    queryKey: ["runtime-config"],
    queryFn: getRuntimeConfig,
    refetchInterval: 10_000
  });
  const runtime = runtimeQuery.data;
  const provider = runtime?.provider;
  const providerStatus = provider?.status;
  const email = runtime?.email;

  useEffect(() => {
    if (!provider || dirty) return;
    const selectedProvider = provider.selected || NVIDIA_DEFAULTS.provider;
    const defaults = PROVIDER_DEFAULTS[selectedProvider] ?? PROVIDER_DEFAULTS.nvidia;
    setForm({
      provider: selectedProvider,
      model: provider.chat_model || defaults.model,
      baseUrl: providerStatus?.base_url ?? defaults.baseUrl,
      temperature: String(provider.temperature ?? NVIDIA_DEFAULTS.temperature),
      topP: String(provider.top_p ?? NVIDIA_DEFAULTS.topP),
      maxTokens: String(provider.max_tokens ?? NVIDIA_DEFAULTS.maxTokens),
      maxRetries: String(provider.max_retries ?? NVIDIA_DEFAULTS.maxRetries),
      timeoutSeconds: String(provider.timeout_seconds ?? NVIDIA_DEFAULTS.timeoutSeconds)
    });
  }, [dirty, provider, providerStatus?.base_url]);

  useEffect(() => {
    if (!email || emailDirty) return;
    setEmailForm({
      backend: email.backend || EMAIL_DEFAULTS.backend,
      host: email.host || "",
      port: String(email.port ?? EMAIL_DEFAULTS.port),
      username: "",
      sender: email.sender || "",
      useTls: Boolean(email.use_tls),
      useSsl: Boolean(email.use_ssl),
      timeoutSeconds: String(email.timeout_seconds ?? EMAIL_DEFAULTS.timeoutSeconds),
      outboxDir: email.outbox_dir || "",
      frontendOrigin: email.frontend_origin || EMAIL_DEFAULTS.frontendOrigin,
      testRecipient: ""
    });
  }, [email, emailDirty]);

  const providerIsLocal = provider?.selected === "local" || providerStatus?.provider === "local";
  const providerNetworkBlocked = /network access is blocked/i.test(providerStatus?.reason ?? "");
  const statusTone = providerStatus?.available
    ? "emerald"
    : providerIsLocal
      ? "cyan"
    : providerNetworkBlocked
      ? "amber"
    : provider?.api_key_present
      ? "amber"
      : "slate";
  const statusLabel = providerStatus?.available
    ? "Ready"
    : providerIsLocal
      ? "Local fallback"
    : providerNetworkBlocked
      ? "Network blocked"
    : provider?.api_key_present
      ? "Configured"
      : "Missing NVIDIA key";
  const emailTone = email?.backend === "smtp" && email.smtp_configured
    ? "emerald"
    : email?.backend === "file"
      ? "amber"
      : "slate";
  const emailStatusLabel = email?.backend === "smtp" && email.smtp_configured
    ? "SMTP ready"
    : email?.backend === "file"
      ? "Outbox only"
      : "SMTP missing";

  const mutation = useMutation({
    mutationFn: (verify: boolean) => {
      const defaults = PROVIDER_DEFAULTS[form.provider] ?? PROVIDER_DEFAULTS.nvidia;
      return configureProvider({
        provider: form.provider,
        model: form.model || defaults.model,
        base_url: form.baseUrl || defaults.baseUrl,
        api_key: apiKey || undefined,
        temperature: toNumber(form.temperature, Number(NVIDIA_DEFAULTS.temperature)),
        top_p: toNumber(form.topP, Number(NVIDIA_DEFAULTS.topP)),
        max_tokens: toNumber(form.maxTokens, Number(NVIDIA_DEFAULTS.maxTokens)),
        max_retries: toNumber(form.maxRetries, Number(NVIDIA_DEFAULTS.maxRetries)),
        timeout_seconds: toNumber(form.timeoutSeconds, Number(NVIDIA_DEFAULTS.timeoutSeconds)),
        verify
      });
    },
    onSuccess: async () => {
      setApiKey("");
      setDirty(false);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["runtime-config"] }),
        queryClient.invalidateQueries({ queryKey: ["metrics"] })
      ]);
      pushToast({ title: "Provider configuration updated", variant: "success" });
    },
    onError: (error) => {
      pushToast({
        title: "Provider update failed",
        description: error instanceof Error ? error.message : "Unable to update provider.",
        variant: "error"
      });
    }
  });

  const emailMutation = useMutation({
    mutationFn: (verify: boolean) =>
      configureEmail({
        backend: emailForm.backend,
        host: emailForm.host,
        port: toNumber(emailForm.port, Number(EMAIL_DEFAULTS.port)),
        username: emailForm.username || undefined,
        password: smtpPassword || undefined,
        sender: emailForm.sender,
        use_tls: emailForm.useTls,
        use_ssl: emailForm.useSsl,
        timeout_seconds: toNumber(emailForm.timeoutSeconds, Number(EMAIL_DEFAULTS.timeoutSeconds)),
        outbox_dir: emailForm.outboxDir || undefined,
        frontend_origin: emailForm.frontendOrigin,
        verify,
        test_recipient: emailForm.testRecipient || undefined
      }),
    onSuccess: async () => {
      setSmtpPassword("");
      setEmailDirty(false);
      await queryClient.invalidateQueries({ queryKey: ["runtime-config"] });
      pushToast({ title: "Email delivery settings saved", variant: "success" });
    },
    onError: (error) => {
      pushToast({
        title: "Email configuration failed",
        description: error instanceof Error ? error.message : "Unable to save email settings.",
        variant: "error"
      });
    }
  });

  const securityQuestionMutation = useMutation({
    mutationFn: () => saveSecurityQuestion({ security_question: securityQuestion, security_answer: securityAnswer }),
    onSuccess: (response) => {
      setUser(response.user);
      setSecurityAnswer("");
      pushToast({ title: "Recovery question saved", variant: "success" });
    },
    onError: (error) => {
      pushToast({
        title: "Recovery save failed",
        description: error instanceof Error ? error.message : "Unable to save recovery question.",
        variant: "error"
      });
    }
  });

  const connectionTestMutation = useMutation({
    mutationFn: getHealth,
    onSuccess: (health) => {
      const target = CONNECTION_TARGETS.find((item) => item.id === selectedConnection)?.label ?? selectedConnection;
      const tableCount = health.schema_tables?.length ?? 0;
      const message = `Backend healthy (${health.status}) · ${tableCount} indexed tables · Target: ${target}`;
      setConnectionCheck({ ok: true, message });
      pushToast({ title: "Connection verified", description: message, variant: "success" });
    },
    onError: (error) => {
      const message = error instanceof Error ? error.message : "Connection check failed.";
      setConnectionCheck({ ok: false, message });
      pushToast({ title: "Connection check failed", description: message, variant: "error" });
    }
  });

  const errorMessage = useMemo(() => {
    if (!mutation.error) return "";
    const message = mutation.error instanceof Error ? mutation.error.message : String(mutation.error);
    try {
      return JSON.parse(message).error || message;
    } catch {
      return message;
    }
  }, [mutation.error]);

  const emailErrorMessage = useMemo(() => {
    if (!emailMutation.error) return "";
    const message = emailMutation.error instanceof Error ? emailMutation.error.message : String(emailMutation.error);
    try {
      return JSON.parse(message).error || message;
    } catch {
      return message;
    }
  }, [emailMutation.error]);

  function updateForm(key: keyof ProviderForm, value: string) {
    setDirty(true);
    setForm((current) => {
      if (key === "provider") {
        const defaults = PROVIDER_DEFAULTS[value] ?? PROVIDER_DEFAULTS.nvidia;
        return { ...current, provider: value, model: defaults.model, baseUrl: defaults.baseUrl };
      }
      return { ...current, [key]: value };
    });
  }

  function updateEmailForm<K extends keyof EmailForm>(key: K, value: EmailForm[K]) {
    setEmailDirty(true);
    setEmailForm((current) => ({ ...current, [key]: value }));
  }

  function submitProvider(verify: boolean) {
    mutation.mutate(verify);
  }

  function submitEmail(verify: boolean) {
    emailMutation.mutate(verify);
  }

  const togglePref = (key: keyof WorkspacePreferences, value: boolean, label: string) => {
    updatePreferences({ [key]: value });
    pushToast({ title: `${label} ${value ? "enabled" : "disabled"}`, variant: "default", duration: 2000 });
  };

  return (
    <AppShell>
      <PageHeader title="Settings" description="Runtime controls for provider access, data context, validation, and user preferences." />
      <div className="grid gap-4 xl:grid-cols-2">
        <Card className="xl:col-span-2">
          <CardHeader className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <CardTitle className="flex items-center gap-2">
              <BrainCircuit className="h-4 w-4 text-cyan-600 dark:text-cyan-200" />
              Query Engine Provider
            </CardTitle>
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={statusTone}>{statusLabel}</Badge>
              <Badge tone={provider?.runtime_configured ? "cyan" : "slate"}>
                {provider?.runtime_configured ? "Runtime saved" : "Session only"}
              </Badge>
            </div>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="grid gap-3 md:grid-cols-4">
              <RuntimeStat
                icon={<ServerCog className="h-4 w-4" />}
                label="Provider"
                value={providerStatus?.provider || form.provider}
              />
              <RuntimeStat
                icon={<Zap className="h-4 w-4" />}
                label="Engine"
                value={providerStatus?.model || form.model}
              />
              <RuntimeStat
                icon={provider?.api_key_present ? <CheckCircle2 className="h-4 w-4" /> : <CircleSlash className="h-4 w-4" />}
                label="Key"
                value={providerIsLocal ? "Not used" : provider?.api_key_present ? "Stored" : "Required"}
              />
              <RuntimeStat
                icon={<ShieldCheck className="h-4 w-4" />}
                label="Adapter"
                value={providerStatus?.adapter || provider?.adapter || "N/A"}
              />
            </div>

            <div className="grid gap-4 lg:grid-cols-[1.1fr_0.9fr]">
              <div className="space-y-3">
                <div className="grid gap-3 md:grid-cols-2">
                  <Field label="Provider">
                    <select
                      value={form.provider}
                      onChange={(event) => updateForm("provider", event.target.value)}
                      className="h-11 w-full rounded-xl border border-slate-200/80 bg-white px-3 text-sm text-slate-900 outline-none focus:border-cyan-400 focus:ring-4 focus:ring-cyan-300/15 dark:border-white/10 dark:bg-slate-950/70 dark:text-white"
                      aria-label="Query engine provider"
                    >
                      <option value="nvidia">NVIDIA</option>
                      <option value="openai">Custom OpenAI-Compatible</option>
                      <option value="local">Local Planner</option>
                    </select>
                  </Field>
                  <Field label="Engine">
                    <Input
                      value={form.model}
                      onChange={(event) => updateForm("model", event.target.value)}
                      aria-label="Engine preset"
                    />
                  </Field>
                </div>
                <Field label="Base URL">
                  <Input
                    value={form.baseUrl}
                    onChange={(event) => updateForm("baseUrl", event.target.value)}
                    aria-label="Provider base URL"
                  />
                </Field>
                <div className="space-y-1.5">
                  <label htmlFor="settings-llm-api-key" className="text-xs font-medium uppercase text-slate-500 dark:text-slate-400">API Key</label>
                  <div className="relative">
                    <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                    <Input
                      id="settings-llm-api-key"
                      value={apiKey}
                      onChange={(event) => setApiKey(event.target.value)}
                      type={showApiKey ? "text" : "password"}
                      className="pl-9 pr-10"
                      placeholder={provider?.api_key_present ? "Stored key will be reused" : "Enter provider key"}
                      aria-label="Provider API key"
                    />
                    <button
                      type="button"
                      onClick={() => setShowApiKey((prev) => !prev)}
                      aria-label={showApiKey ? "Hide API key" : "Show API key"}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-900 dark:hover:text-white"
                    >
                      {showApiKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
                <Field label="Temperature">
                  <Input
                    value={form.temperature}
                    onChange={(event) => updateForm("temperature", event.target.value)}
                    inputMode="decimal"
                    aria-label="Temperature"
                  />
                </Field>
                <Field label="Top P">
                  <Input
                    value={form.topP}
                    onChange={(event) => updateForm("topP", event.target.value)}
                    inputMode="decimal"
                    aria-label="Top P"
                  />
                </Field>
                <div className="grid gap-3 sm:grid-cols-3">
                  <Field label="Tokens">
                    <Input
                      value={form.maxTokens}
                      onChange={(event) => updateForm("maxTokens", event.target.value)}
                      inputMode="numeric"
                      aria-label="Max tokens"
                    />
                  </Field>
                  <Field label="Retries">
                    <Input
                      value={form.maxRetries}
                      onChange={(event) => updateForm("maxRetries", event.target.value)}
                      inputMode="numeric"
                      aria-label="Max retries"
                    />
                  </Field>
                  <Field label="Timeout">
                    <Input
                      value={form.timeoutSeconds}
                      onChange={(event) => updateForm("timeoutSeconds", event.target.value)}
                      inputMode="numeric"
                      aria-label="Provider timeout seconds"
                    />
                  </Field>
                </div>
              </div>
            </div>

            {providerStatus?.reason ? (
              <div className={`rounded-md border px-3 py-2 text-sm ${providerIsLocal ? "border-cyan-300/25 bg-cyan-300/10 text-cyan-800 dark:text-cyan-100" : "border-amber-300/25 bg-amber-300/10 text-amber-800 dark:text-amber-100"}`}>
                {providerStatus.reason}
              </div>
            ) : null}
            {errorMessage ? (
              <div className="rounded-md border border-rose-300/25 bg-rose-300/10 px-3 py-2 text-sm text-rose-700 dark:text-rose-100">
                {errorMessage}
              </div>
            ) : null}

            <div className="flex flex-wrap gap-2">
              <Button onClick={() => submitProvider(false)} disabled={mutation.isPending}>
                {mutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
                {form.provider === "nvidia" ? "Activate NVIDIA" : "Activate provider"}
              </Button>
              <Button variant="outline" onClick={() => submitProvider(true)} disabled={mutation.isPending}>
                <RefreshCw className="h-4 w-4" />
                Save and test
              </Button>
              <Button variant="ghost" onClick={() => { void runtimeQuery.refetch(); }} disabled={runtimeQuery.isFetching}>
                <RefreshCw className={`h-4 w-4 ${runtimeQuery.isFetching ? "animate-spin" : ""}`} />
                Refresh status
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card className="xl:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between gap-3">
            <CardTitle className="flex items-center gap-2"><ShieldQuestion className="h-4 w-4 text-cyan-600 dark:text-cyan-200" />Account Recovery</CardTitle>
            <Badge tone={user?.has_security_question ? "emerald" : "amber"}>{user?.has_security_question ? "Recovery ready" : "Add a question"}</Badge>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm text-slate-500">Set or replace the security question used when you reset your password. Your answer is stored as a secure hash.</p>
            <div className="grid gap-3 md:grid-cols-[1fr_1fr_auto] md:items-end">
              <Field label="Security question">
                <select
                  value={securityQuestion}
                  onChange={(event) => setSecurityQuestion(event.target.value)}
                  className="h-11 w-full rounded-xl border border-slate-200/80 bg-white px-3 text-sm text-slate-900 outline-none focus:border-cyan-400 focus:ring-4 focus:ring-cyan-300/15 dark:border-white/10 dark:bg-slate-950/70 dark:text-white"
                >
                  {SECURITY_QUESTIONS.map((question) => <option key={question} value={question}>{question}</option>)}
                </select>
              </Field>
              <Field label="Your answer"><Input value={securityAnswer} onChange={(event) => setSecurityAnswer(event.target.value)} autoComplete="off" /></Field>
              <Button onClick={() => securityQuestionMutation.mutate()} disabled={securityQuestionMutation.isPending || securityAnswer.trim().length < 2}>
                {securityQuestionMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
                Save recovery
              </Button>
            </div>
            {securityQuestionMutation.error ? <div className="rounded-md border border-rose-300/25 bg-rose-300/10 px-3 py-2 text-sm text-rose-700 dark:text-rose-100">{securityQuestionMutation.error instanceof Error ? securityQuestionMutation.error.message : "Unable to save the recovery question."}</div> : null}
            {securityQuestionMutation.isSuccess ? <div className="rounded-md border border-emerald-300/25 bg-emerald-300/10 px-3 py-2 text-sm text-emerald-700 dark:text-emerald-100">Recovery question saved.</div> : null}
          </CardContent>
        </Card>

        <Card className="xl:col-span-2">
          <CardHeader className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <CardTitle className="flex items-center gap-2">
              <MailCheck className="h-4 w-4 text-cyan-600 dark:text-cyan-200" />
              Email Delivery
            </CardTitle>
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={emailTone}>{emailStatusLabel}</Badge>
              <Badge tone={email?.password_present ? "emerald" : "slate"}>
                {email?.password_present ? "Password stored" : "Password required"}
              </Badge>
            </div>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="grid gap-3 md:grid-cols-4">
              <RuntimeStat
                icon={<ServerCog className="h-4 w-4" />}
                label="Backend"
                value={email?.backend || emailForm.backend}
              />
              <RuntimeStat
                icon={<Database className="h-4 w-4" />}
                label="Host"
                value={email?.host || "Not configured"}
              />
              <RuntimeStat
                icon={<MailCheck className="h-4 w-4" />}
                label="From"
                value={email?.sender || "Not configured"}
              />
              <RuntimeStat
                icon={<ShieldCheck className="h-4 w-4" />}
                label="Reset URL"
                value={email?.frontend_origin || emailForm.frontendOrigin}
              />
            </div>

            <div className="grid gap-4 lg:grid-cols-[1fr_1fr]">
              <div className="space-y-3">
                <div className="grid gap-3 md:grid-cols-[0.7fr_1.3fr]">
                  <Field label="Backend">
                    <select
                      value={emailForm.backend}
                      onChange={(event) => updateEmailForm("backend", event.target.value)}
                      className="h-11 w-full rounded-xl border border-slate-200/80 bg-white px-3 text-sm text-slate-900 outline-none focus:border-cyan-400 focus:ring-4 focus:ring-cyan-300/15 dark:border-white/10 dark:bg-slate-950/70 dark:text-white"
                      aria-label="Email backend"
                    >
                      <option value="smtp">SMTP</option>
                      <option value="file">Development outbox</option>
                    </select>
                  </Field>
                  <Field label="SMTP Host">
                    <Input
                      value={emailForm.host}
                      onChange={(event) => updateEmailForm("host", event.target.value)}
                      placeholder="smtp.gmail.com"
                      aria-label="SMTP host"
                    />
                  </Field>
                </div>
                <div className="grid gap-3 md:grid-cols-[0.5fr_1fr_1fr]">
                  <Field label="Port">
                    <Input
                      value={emailForm.port}
                      onChange={(event) => updateEmailForm("port", event.target.value)}
                      inputMode="numeric"
                      aria-label="SMTP port"
                    />
                  </Field>
                  <Field label="Username">
                    <Input
                      value={emailForm.username}
                      onChange={(event) => updateEmailForm("username", event.target.value)}
                      placeholder={email?.username_present ? "Stored username will be reused" : "SMTP username"}
                      aria-label="SMTP username"
                    />
                  </Field>
                  <Field label="From Address">
                    <Input
                      value={emailForm.sender}
                      onChange={(event) => updateEmailForm("sender", event.target.value)}
                      placeholder="sql-copilot@example.com"
                      aria-label="SMTP from address"
                    />
                  </Field>
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="settings-smtp-password" className="text-xs font-medium uppercase text-slate-500 dark:text-slate-400">SMTP Password</label>
                  <div className="relative">
                    <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                    <Input
                      id="settings-smtp-password"
                      value={smtpPassword}
                      onChange={(event) => setSmtpPassword(event.target.value)}
                      type={showSmtpPassword ? "text" : "password"}
                      className="pl-9 pr-10"
                      placeholder={email?.password_present ? "Stored password will be reused" : "SMTP password or app password"}
                      aria-label="SMTP password"
                    />
                    <button
                      type="button"
                      onClick={() => setShowSmtpPassword((prev) => !prev)}
                      aria-label={showSmtpPassword ? "Hide SMTP password" : "Show SMTP password"}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-900 dark:hover:text-white"
                    >
                      {showSmtpPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>
              </div>

              <div className="space-y-3">
                <Field label="Password Reset Base URL">
                  <Input
                    value={emailForm.frontendOrigin}
                    onChange={(event) => updateEmailForm("frontendOrigin", event.target.value)}
                    aria-label="Password reset base URL"
                  />
                </Field>
                <Field label="Outbox Directory">
                  <Input
                    value={emailForm.outboxDir}
                    onChange={(event) => updateEmailForm("outboxDir", event.target.value)}
                    aria-label="Email outbox directory"
                  />
                </Field>
                <div className="grid gap-3 md:grid-cols-2">
                  <ToggleField
                    label="STARTTLS"
                    checked={emailForm.useTls}
                    onCheckedChange={(checked) => updateEmailForm("useTls", checked)}
                  />
                  <ToggleField
                    label="SSL"
                    checked={emailForm.useSsl}
                    onCheckedChange={(checked) => updateEmailForm("useSsl", checked)}
                  />
                </div>
                <div className="grid gap-3 md:grid-cols-[0.6fr_1.4fr]">
                  <Field label="Timeout">
                    <Input
                      value={emailForm.timeoutSeconds}
                      onChange={(event) => updateEmailForm("timeoutSeconds", event.target.value)}
                      inputMode="numeric"
                      aria-label="SMTP timeout"
                    />
                  </Field>
                  <Field label="Test Recipient">
                    <Input
                      value={emailForm.testRecipient}
                      onChange={(event) => updateEmailForm("testRecipient", event.target.value)}
                      type="email"
                      placeholder="you@example.com"
                      aria-label="Email test recipient"
                    />
                  </Field>
                </div>
              </div>
            </div>

            {emailMutation.data?.delivery?.status ? (
              <div className="rounded-md border border-emerald-300/25 bg-emerald-300/10 px-3 py-2 text-sm text-emerald-700 dark:text-emerald-100">
                Email test status: {emailMutation.data.delivery.status}
                {emailMutation.data.delivery.outbox_path ? ` at ${emailMutation.data.delivery.outbox_path}` : ""}
                {emailMutation.data.delivery.reason ? ` - ${emailMutation.data.delivery.reason}` : ""}
              </div>
            ) : null}
            {emailErrorMessage ? (
              <div className="rounded-md border border-rose-300/25 bg-rose-300/10 px-3 py-2 text-sm text-rose-700 dark:text-rose-100">
                {emailErrorMessage}
              </div>
            ) : null}

            <div className="flex flex-wrap gap-2">
              <Button onClick={() => submitEmail(false)} disabled={emailMutation.isPending}>
                {emailMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
                Save email
              </Button>
              <Button variant="outline" onClick={() => submitEmail(true)} disabled={emailMutation.isPending}>
                <MailCheck className="h-4 w-4" />
                Save and send test
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle className="flex items-center gap-2"><Database className="h-4 w-4 text-cyan-600 dark:text-cyan-200" />Database Connections</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <Field label="Active connection target">
              <select
                value={selectedConnection}
                onChange={(event) => {
                  setSelectedConnection(event.target.value);
                  setConnectionCheck(null);
                }}
                aria-label="Database connection target"
                className="h-11 w-full rounded-xl border border-slate-200/80 bg-white px-3 text-sm text-slate-900 outline-none focus:border-cyan-400 dark:border-white/10 dark:bg-slate-950/70 dark:text-white"
              >
                {CONNECTION_TARGETS.map((item) => (
                  <option key={item.id} value={item.id}>{item.label}</option>
                ))}
              </select>
            </Field>
            {connectionCheck ? (
              <div className={`rounded-lg border px-3 py-2 text-xs leading-5 ${connectionCheck.ok ? "border-emerald-300/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-100" : "border-rose-300/30 bg-rose-500/10 text-rose-700 dark:text-rose-100"}`}>
                {connectionCheck.message}
              </div>
            ) : null}
            <Button variant="outline" onClick={() => connectionTestMutation.mutate()} disabled={connectionTestMutation.isPending}>
              {connectionTestMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
              {connectionTestMutation.isPending ? "Testing connection" : "Test connection"}
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2"><SlidersHorizontal className="h-4 w-4 text-cyan-600 dark:text-cyan-200" />Query Review Settings</CardTitle>
            <Button
              variant="ghost"
              className="h-8 px-2.5 text-xs"
              onClick={() => {
                resetPreferences();
                pushToast({ title: "Workspace preferences reset", variant: "success", duration: 2000 });
              }}
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset
            </Button>
          </CardHeader>
          <CardContent className="space-y-4">
            <Field label={`Confidence threshold (${preferences.confidenceThreshold}%)`}>
              <input
                type="range"
                min={40}
                max={95}
                step={5}
                value={preferences.confidenceThreshold}
                onChange={(event) => updatePreferences({ confidenceThreshold: Number(event.target.value) })}
                aria-label="Confidence threshold"
                className="w-full accent-cyan-400"
              />
            </Field>
            <Field label="Validation strictness">
              <select
                value={preferences.validationStrictness}
                onChange={(event) => updatePreferences({ validationStrictness: event.target.value as WorkspacePreferences["validationStrictness"] })}
                aria-label="Validation strictness"
                className="h-10 w-full rounded-xl border border-slate-200/80 bg-white px-3 text-sm text-slate-900 outline-none focus:border-cyan-400 dark:border-white/10 dark:bg-slate-950/70 dark:text-white"
              >
                <option value="high">High (recommended)</option>
                <option value="medium">Medium</option>
                <option value="low">Permissive</option>
              </select>
            </Field>
            <SettingRow
              label="Require join path explanation"
              checked={preferences.requireJoinExplanation}
              onCheckedChange={(checked) => togglePref("requireJoinExplanation", checked, "Join path explanation")}
            />
            <SettingRow
              label="Clarification mode"
              checked={preferences.clarificationMode}
              onCheckedChange={(checked) => togglePref("clarificationMode", checked, "Clarification mode")}
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Data Context</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <Field label="Table context priority">
              <select
                value={preferences.tableContextPriority}
                onChange={(event) => updatePreferences({ tableContextPriority: event.target.value as WorkspacePreferences["tableContextPriority"] })}
                aria-label="Table context priority"
                className="h-10 w-full rounded-xl border border-slate-200/80 bg-white px-3 text-sm text-slate-900 outline-none focus:border-cyan-400 dark:border-white/10 dark:bg-slate-950/70 dark:text-white"
              >
                <option value="balanced">Balanced</option>
                <option value="precision">High precision</option>
                <option value="coverage">Broad schema coverage</option>
              </select>
            </Field>
            <Field label="Relationship context priority">
              <select
                value={preferences.relationshipContextPriority}
                onChange={(event) => updatePreferences({ relationshipContextPriority: event.target.value as WorkspacePreferences["relationshipContextPriority"] })}
                aria-label="Relationship context priority"
                className="h-10 w-full rounded-xl border border-slate-200/80 bg-white px-3 text-sm text-slate-900 outline-none focus:border-cyan-400 dark:border-white/10 dark:bg-slate-950/70 dark:text-white"
              >
                <option value="balanced">Balanced</option>
                <option value="direct">Direct foreign keys first</option>
                <option value="multi-hop">Multi-hop join inference</option>
              </select>
            </Field>
            <SettingRow
              label="Smart context selection"
              checked={preferences.smartContextSelection}
              onCheckedChange={(checked) => togglePref("smartContextSelection", checked, "Smart context selection")}
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2"><LockKeyhole className="h-4 w-4 text-cyan-600 dark:text-cyan-200" />Security</CardTitle>
            <Badge tone="emerald">Policy enforced</Badge>
          </CardHeader>
          <CardContent className="space-y-3">
            <SettingRow label="Allow SELECT only" checked disabled badge="Enforced" />
            <SettingRow label="Block DDL" checked disabled badge="Enforced" />
            <SettingRow label="Block DML" checked disabled badge="Enforced" />
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Theme Selection</CardTitle></CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            <Button variant={theme === "dark" ? "primary" : "outline"} onClick={() => setTheme("dark")}><Moon className="h-4 w-4" />Dark</Button>
            <Button variant={theme === "light" ? "primary" : "outline"} onClick={() => setTheme("light")}><Sun className="h-4 w-4" />Light</Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle className="flex items-center gap-2"><Bell className="h-4 w-4 text-cyan-600 dark:text-cyan-200" />Notifications and Audit Logs</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <SettingRow
              label="Validation alerts"
              checked={preferences.validationAlerts}
              onCheckedChange={(checked) => togglePref("validationAlerts", checked, "Validation alerts")}
            />
            <SettingRow
              label="Schema request updates"
              checked={preferences.schemaRequestUpdates}
              onCheckedChange={(checked) => togglePref("schemaRequestUpdates", checked, "Schema request updates")}
            />
            <SettingRow
              label="Audit log capture"
              checked={preferences.auditLogCapture}
              onCheckedChange={(checked) => togglePref("auditLogCapture", checked, "Audit log capture")}
            />
          </CardContent>
        </Card>
      </div>
    </AppShell>
  );
}

function RuntimeStat({ icon, label, value }: { icon: ReactNode; label: string; value: string }) {
  return (
    <div className="min-w-0 rounded-md border border-slate-200/80 bg-slate-50/80 p-3 dark:border-white/10 dark:bg-slate-950/45">
      <div className="mb-2 flex items-center gap-2 text-slate-500 dark:text-slate-400">
        {icon}
        <span className="text-xs font-medium uppercase">{label}</span>
      </div>
      <div className="truncate text-sm font-semibold text-slate-950 dark:text-white" title={value}>{value}</div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block space-y-1.5">
      <span className="text-xs font-medium uppercase text-slate-500 dark:text-slate-400">{label}</span>
      {children}
    </label>
  );
}

function ToggleField({
  label,
  checked,
  onCheckedChange
}: {
  label: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
}) {
  return (
    <div className="flex h-11 items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-slate-50/80 px-3 dark:border-white/10 dark:bg-slate-950/45">
      <span className="text-sm text-slate-700 dark:text-slate-300">{label}</span>
      <Switch checked={checked} onCheckedChange={onCheckedChange} aria-label={label} />
    </div>
  );
}

function SettingRow({
  label,
  checked,
  onCheckedChange,
  disabled = false,
  badge
}: {
  label: string;
  checked: boolean;
  onCheckedChange?: (checked: boolean) => void;
  disabled?: boolean;
  badge?: string;
}) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-slate-50/80 p-3 dark:border-white/10 dark:bg-white/[0.04]">
      <div className="flex min-w-0 items-center gap-2">
        <span className="text-sm text-slate-700 dark:text-slate-300">{label}</span>
        {badge ? <Badge tone="slate" className="h-5 px-1.5 text-[10px]">{badge}</Badge> : null}
      </div>
      <Switch checked={checked} onCheckedChange={onCheckedChange} disabled={disabled} aria-label={label} />
    </div>
  );
}

function toNumber(value: string, fallback: number) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}
