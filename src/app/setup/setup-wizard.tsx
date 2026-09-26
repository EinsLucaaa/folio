"use client";

import { useState, type ReactNode } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { ArrowLeft, ArrowRight, Check, GitBranch, Globe, KeyRound, Lock, Rocket, Search, ShieldCheck } from "lucide-react";

import { Brand } from "@/components/brand";
import { AnimatedBadge } from "@/components/motion/animated-badge";
import { Button } from "@/components/motion/button";
import { Input } from "@/components/motion/input";
import { Loader } from "@/components/motion/loader";
import { TextReveal } from "@/components/motion/text-reveal";

type Auth = "none" | "token" | "ssh";

const AUTHS: { id: Auth; name: string; hint: string; icon: typeof Lock }[] = [
  { id: "none", name: "Public", hint: "A public repository. No credentials.", icon: Globe },
  { id: "token", name: "Access token", hint: "A read-only token for a private repository over https.", icon: KeyRound },
  { id: "ssh", name: "Deploy key", hint: "A read-only SSH deploy key for a private repository.", icon: Lock },
];

const STEPS = ["Repository", "Sync", "Address", "Sign in", "Launch"] as const;
const INTERVALS: [number, string][] = [[1, "1 min"], [5, "5 min"], [15, "15 min"], [60, "1 hour"], [0, "Off"]];

type Form = {
  token: string;
  repoUrl: string; branch: string; subfolder: string; auth: Auth; tokenUser: string; repoToken: string; deployKey: string;
  intervalMinutes: number; webhook: boolean; webhookSecret: string;
  appUrl: string; behindProxy: boolean;
  githubClientId: string; githubClientSecret: string; githubAdmins: string;
};

const initial = (): Form => ({
  token: "", repoUrl: "", branch: "main", subfolder: "", auth: "none", tokenUser: "x-access-token", repoToken: "", deployKey: "",
  intervalMinutes: 5, webhook: false, webhookSecret: "",
  appUrl: typeof window === "undefined" ? "http://localhost:3000" : window.location.origin, behindProxy: false,
  githubClientId: "", githubClientSecret: "", githubAdmins: "",
});

const payload = (f: Form) => ({
  token: f.token,
  repo: { url: f.repoUrl, branch: f.branch, subfolder: f.subfolder, auth: f.auth, tokenUser: f.tokenUser, token: f.repoToken, deployKey: f.deployKey },
  sync: { intervalMinutes: f.intervalMinutes, webhook: f.webhook, webhookSecret: f.webhookSecret },
  appUrl: f.appUrl, behindProxy: f.behindProxy,
  github: { clientId: f.githubClientId, clientSecret: f.githubClientSecret, admins: f.githubAdmins },
});

const glass = "rounded-2xl border border-white/10 bg-white/[0.04] p-5 backdrop-blur-xl sm:p-6";

/** Calm full-screen stage: near-black, one faint indigo wash, a hairline grid, a vignette. No motion. */
function Backdrop() {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-black">
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_70%_45%_at_50%_0%,rgba(129,140,248,0.11),transparent_70%)]" />
      <div className="absolute inset-0 [background-image:linear-gradient(to_right,rgba(255,255,255,0.04)_1px,transparent_1px),linear-gradient(to_bottom,rgba(255,255,255,0.04)_1px,transparent_1px)] [background-size:56px_56px] [mask-image:radial-gradient(ellipse_at_50%_15%,#000,transparent_70%)]" />
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_40%,transparent_35%,#000_100%)]" />
    </div>
  );
}

function StepHeader({ eyebrow, title, description }: { eyebrow: string; title: string; description: string }) {
  return (
    <div className="mb-8">
      <div className="mb-4"><span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs font-medium text-white/80"><span className="size-1.5 rounded-full bg-brand" />{eyebrow}</span></div>
      <TextReveal as="h1" split="word" stagger={0.07} blur={10} className="text-4xl font-semibold leading-[1.08] tracking-tight text-white sm:text-5xl" text={title} />
      <motion.p initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.45, duration: 0.5 }} className="mt-4 max-w-md text-base leading-relaxed text-white/60">{description}</motion.p>
    </div>
  );
}

function Switch({ label, hint, checked, onChange }: { label: string; hint?: string; checked: boolean; onChange: (value: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={checked} onClick={() => onChange(!checked)} className="flex w-full items-start gap-3 rounded-xl border border-white/10 bg-white/[0.03] p-3 text-left transition-colors hover:border-white/20">
      <span className={`mt-0.5 flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition-colors ${checked ? "bg-brand" : "bg-white/15"}`}><span className={`size-4 rounded-full bg-black transition-transform ${checked ? "translate-x-4" : ""}`} /></span>
      <span><span className="block text-sm font-medium text-white">{label}</span>{hint ? <span className="mt-0.5 block text-xs leading-relaxed text-white/50">{hint}</span> : null}</span>
    </button>
  );
}

function Fields({ children }: { children: ReactNode }) {
  return <div className={`${glass} grid gap-4`}>{children}</div>;
}

const randomSecret = () => {
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};

/** The right column: a miniature of the finished site that fills in as the questions are answered. */
function Preview({ form }: { form: Form }) {
  const reduce = useReducedMotion();
  const host = form.appUrl.replace(/^https?:\/\//, "").replace(/\/+$/, "") || "docs.example.com";
  const name = form.repoUrl.replace(/\.git$/, "").split(/[/:]/).filter(Boolean).slice(-2).join("/") || "owner/docs";
  const bar = (width: string, tone = "bg-white/10") => <span className={`block h-2 rounded-full ${tone}`} style={{ width }} />;
  return (
    <div className="relative">
      <div className="rounded-2xl border border-white/10 bg-[#0b0b0d]/85 shadow-2xl backdrop-blur-xl">
        <div className="flex items-center gap-2 border-b border-white/10 px-4 py-3">
          <span className="size-2.5 rounded-full bg-white/15" /><span className="size-2.5 rounded-full bg-white/15" /><span className="size-2.5 rounded-full bg-white/15" />
          <div className="ml-3 flex min-w-0 flex-1 items-center gap-1.5 rounded-md bg-white/5 px-2.5 py-1 text-[11px] text-white/50">
            <ShieldCheck className="size-3 shrink-0" aria-hidden />
            <span className="truncate font-mono"><motion.span key={host} initial={reduce ? false : { opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} className="inline-block text-white/85">{host}</motion.span>/guide/start</span>
          </div>
        </div>
        <div className="flex items-center gap-3 border-b border-white/10 px-5 py-3"><Brand href="#" /><span className="ml-auto flex h-6 w-32 items-center gap-1.5 rounded-md border border-white/10 px-2 text-[10px] text-white/40"><Search className="size-3" aria-hidden />Search</span></div>
        <div className="grid grid-cols-[9rem_1fr] gap-6 px-5 py-5">
          <div className="grid content-start gap-2.5">
            {bar("70%", "bg-brand/70")}{bar("90%")}{bar("60%")}{bar("80%")}{bar("50%")}
          </div>
          <div className="grid content-start gap-3">
            <span className="block h-4 w-2/3 rounded bg-white/25" />
            {bar("100%")}{bar("92%")}{bar("96%")}
            <div className="my-1 rounded-lg border border-brand/30 bg-brand/[0.07] p-3">{bar("40%", "bg-brand/50")}<div className="mt-2">{bar("85%")}</div></div>
            {bar("88%")}{bar("60%")}
          </div>
        </div>
        <div className="flex items-center justify-between border-t border-white/10 px-5 py-2 font-mono text-[11px] text-white/40">
          <span className="inline-flex items-center gap-1.5"><GitBranch className="size-3" aria-hidden /><motion.span key={name} initial={reduce ? false : { opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }}>{name}</motion.span></span>
          <AnimatePresence mode="wait" initial={false}>
            <motion.span key={form.branch} initial={reduce ? false : { opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="text-brand">{form.branch || "main"}{form.subfolder ? ` / ${form.subfolder}` : ""}</motion.span>
          </AnimatePresence>
        </div>
      </div>
      <div className="mt-4 grid grid-cols-3 gap-3">
        <div className="rounded-xl border border-white/10 bg-white/[0.04] px-4 py-3"><p className="text-[11px] text-white/45">Sync every</p><p className="text-2xl font-semibold text-white">{form.intervalMinutes === 0 ? "Never" : form.intervalMinutes >= 60 ? `${form.intervalMinutes / 60} h` : `${form.intervalMinutes} min`}</p></div>
        <div className="rounded-xl border border-white/10 bg-white/[0.04] px-4 py-3"><p className="text-[11px] text-white/45">Webhook</p><p className="text-2xl font-semibold text-white">{form.webhook ? "On" : "Off"}</p></div>
        <div className="rounded-xl border border-white/10 bg-white/[0.04] px-4 py-3"><p className="text-[11px] text-white/45">Access</p><p className="text-2xl font-semibold text-white">{form.auth === "none" ? "Public" : form.auth === "token" ? "Token" : "Key"}</p></div>
      </div>
    </div>
  );
}

type Props = { mode?: "setup" | "settings"; initial?: Partial<Form>; keep?: { token: boolean; deployKey: boolean; webhook: boolean; github: boolean }; pinned?: string[] };

export function SetupWizard({ mode = "setup", initial: preset, keep, pinned = [] }: Props = {}) {
  const editing = mode === "settings";
  const reduce = useReducedMotion();
  const [step, setStep] = useState(0);
  const [form, setForm] = useState<Form>(() => ({ ...initial(), ...preset }));
  const [test, setTest] = useState<{ ok: boolean; message: string } | null>(null);
  const [busy, setBusy] = useState<"test" | "finish" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const set = <K extends keyof Form>(key: K, value: Form[K]) => {
    setForm((current) => ({ ...current, [key]: value }));
    if (/^(repoUrl|branch|subfolder|auth|tokenUser|repoToken|deployKey)$/.test(String(key))) setTest(null);
  };

  const call = async (url: string) => {
    const response = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload(form)) });
    return (await response.json().catch(() => ({ ok: false, message: "The server did not answer." }))) as { ok: boolean; message?: string };
  };
  const testConnection = async () => {
    setBusy("test"); setError(null);
    const result = await call(editing ? "/api/admin/settings/test" : "/api/setup/test");
    setTest({ ok: result.ok, message: result.message ?? (result.ok ? "Connected." : "Could not connect.") });
    setBusy(null);
  };
  const finish = async () => {
    setBusy("finish"); setError(null);
    const result = await call(editing ? "/api/admin/settings" : "/api/setup");
    if (result.ok) { window.location.href = editing ? "/admin" : "/"; return; }
    setError(result.message ?? "Setup failed.");
    setBusy(null);
  };

  const github = Boolean(form.githubClientId && (form.githubClientSecret || keep?.github));
  const canContinue = step === 0 ? form.repoUrl.trim().length > 0 && (editing || form.token.trim().length > 0) && (editing || test?.ok === true) : true;
  const base = form.appUrl.replace(/\/+$/, "");

  return (
    <div data-theme="graphite" className="relative isolate flex min-h-svh flex-col bg-black text-foreground">
      <Backdrop />
      <header className="relative z-10 flex items-center justify-between gap-4 px-5 py-5 sm:px-8">
        <Brand />
        <nav aria-label="Setup progress" className="flex items-center gap-1.5">
          {STEPS.map((name, index) => (
            <div key={name} className="flex items-center gap-1.5" aria-current={index === step ? "step" : undefined}>
              <motion.div layout={!reduce} className={`flex h-7 items-center overflow-hidden rounded-full border text-xs font-medium ${index === step ? "border-white/25 bg-white/10 px-3 text-white" : index < step ? "w-7 justify-center border-brand/40 bg-brand/10 text-brand" : "w-7 justify-center border-white/10 text-white/35"}`}>
                {index === step ? <span className="whitespace-nowrap">{index + 1} · {name}</span> : index < step ? <Check className="size-3.5" aria-hidden /> : index + 1}
              </motion.div>
              {index < STEPS.length - 1 ? <span aria-hidden className={`hidden h-px w-4 sm:block ${index < step ? "bg-brand/60" : "bg-white/10"}`} /> : null}
            </div>
          ))}
        </nav>
        <span className="hidden w-16 sm:block" />
      </header>

      <main className="relative z-10 mx-auto grid w-full max-w-6xl flex-1 items-center gap-10 px-5 pb-16 pt-4 sm:px-8 lg:grid-cols-[minmax(0,520px)_minmax(0,1fr)] lg:gap-16">
        <div>
          {step > 0 ? <button type="button" onClick={() => setStep(step - 1)} disabled={busy !== null} className="mb-6 inline-flex items-center gap-1.5 text-sm text-white/50 transition-colors hover:text-white"><ArrowLeft className="size-4" aria-hidden />Back</button> : null}
          <motion.div key={step} initial={reduce ? false : { opacity: 0, y: 18, filter: "blur(8px)" }} animate={{ opacity: 1, y: 0, filter: "blur(0px)" }} transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}>
            {step === 0 ? (
              <>
                <StepHeader eyebrow={editing ? "Settings" : "Welcome"} title={editing ? "Change your settings." : "Let’s set up Folio."} description={editing ? "Everything is filled in from the running server. Change what you need and save." : "Point Folio at a Git repository of Markdown files. It clones it and serves it as a docs site."} />
                <div className="grid gap-4">
                  {editing && pinned.length > 0 ? <p role="note" className="rounded-xl border border-amber-300/25 bg-amber-300/10 p-3 text-xs leading-relaxed text-amber-100">Environment variables pin {pinned.length === 1 ? "one setting" : `${pinned.length} settings`} ({pinned.slice(0, 4).join(", ")}{pinned.length > 4 ? "…" : ""}). They override what you save here. Remove them from your container environment to change them.</p> : null}
                  {editing ? null : <Fields>
                    <Input label="Setup code" value={form.token} onChange={(value) => set("token", value)} placeholder="Shown in the server log" autoComplete="off" spellCheck={false} />
                    <p className="-mt-2 text-xs leading-relaxed text-white/45">Find it in the container log, on the line “Open …/setup and enter the setup code”. It proves the server is yours.</p>
                  </Fields>}
                  <Fields>
                    <Input label="Repository address" value={form.repoUrl} onChange={(value) => set("repoUrl", value)} placeholder="https://github.com/you/docs.git" spellCheck={false} />
                    <div className="grid grid-cols-2 gap-3">
                      <Input label="Branch" value={form.branch} onChange={(value) => set("branch", value)} spellCheck={false} />
                      <Input label="Subfolder (optional)" value={form.subfolder} onChange={(value) => set("subfolder", value)} placeholder="docs" spellCheck={false} />
                    </div>
                  </Fields>
                  <div className="grid grid-cols-3 gap-3">
                    {AUTHS.map((item) => (
                      <button key={item.id} type="button" onClick={() => set("auth", item.id)} aria-pressed={form.auth === item.id}
                        className={`rounded-xl border p-3.5 text-left backdrop-blur transition-colors ${form.auth === item.id ? "border-brand/60 bg-brand/[0.08]" : "border-white/10 bg-white/[0.03] hover:border-white/25"}`}>
                        <item.icon className={`mb-2 size-4 ${form.auth === item.id ? "text-brand" : "text-white/50"}`} aria-hidden />
                        <span className="block text-sm font-medium text-white">{item.name}</span>
                        <span className="mt-0.5 block text-xs leading-relaxed text-white/45">{item.hint}</span>
                      </button>
                    ))}
                  </div>
                  {form.auth === "token" ? (
                    <Fields>
                      <Input label="Access token" type="password" value={form.repoToken} onChange={(value) => set("repoToken", value)} placeholder={keep?.token ? "Unchanged" : "ghp_… or a GitLab token"} autoComplete="off" />
                      <Input label="Token user name" value={form.tokenUser} onChange={(value) => set("tokenUser", value)} spellCheck={false} />
                      <p className="-mt-2 text-xs leading-relaxed text-white/45">Use a fine-grained token with read-only access to this one repository. Folio stores it in a file only the server can read, and never shows it again.</p>
                    </Fields>
                  ) : null}
                  {form.auth === "ssh" ? (
                    <Fields>
                      <label className="grid gap-1.5">
                        <span className="text-xs font-medium text-white/60">Private deploy key</span>
                        <textarea value={form.deployKey} onChange={(event) => set("deployKey", event.target.value)} rows={5} spellCheck={false} autoComplete="off" placeholder={keep?.deployKey ? "Unchanged" : "-----BEGIN OPENSSH PRIVATE KEY-----"} className="rounded-xl border border-white/10 bg-white/[0.03] p-3 font-mono text-xs text-white outline-none placeholder:text-white/30 focus-visible:border-brand/60" />
                      </label>
                      <p className="-mt-2 text-xs leading-relaxed text-white/45">Add the public half as a read-only deploy key on the repository. Use an ssh:// or git@ address above.</p>
                    </Fields>
                  ) : null}
                  <div className="flex flex-wrap items-center gap-3">
                    <Button type="button" variant="outline" onClick={() => void testConnection()} disabled={busy !== null || !form.repoUrl.trim() || (!editing && !form.token.trim())}>{busy === "test" ? <Loader variant="spinner" size={14} className="text-current" label="Testing" /> : null}Test repository</Button>
                    {test ? <AnimatedBadge status={test.ok ? "success" : "danger"} size="sm" className="max-w-full">{test.message.split("\n")[0]?.slice(0, 90)}</AnimatedBadge> : <span className="text-xs text-white/40">{editing ? "Saving tests it too." : "Test it to continue."}</span>}
                  </div>
                </div>
              </>
            ) : null}

            {step === 1 ? (
              <>
                <StepHeader eyebrow="Sync" title="How fresh should it stay?" description="Folio pulls the repository on a timer. A webhook makes it pull the moment you push." />
                <div className="grid gap-4">
                  <Fields>
                    <div>
                      <p className="mb-1.5 text-xs font-medium text-white/60">Check for changes every</p>
                      <div className="flex flex-wrap gap-1.5">{INTERVALS.map(([value, label]) => <button key={value} type="button" onClick={() => set("intervalMinutes", value)} aria-pressed={form.intervalMinutes === value} className={`rounded-full border px-2.5 py-1 text-xs transition-colors ${form.intervalMinutes === value ? "border-brand/60 bg-brand/10 text-brand" : "border-white/10 text-white/55 hover:border-white/25"}`}>{label}</button>)}</div>
                    </div>
                  </Fields>
                  <Switch label="Accept a webhook" hint="A push to the branch then syncs at once. Works with GitHub, GitLab and any script." checked={form.webhook} onChange={(value) => { set("webhook", value); if (value && !form.webhookSecret && !keep?.webhook) set("webhookSecret", randomSecret()); }} />
                  {form.webhook ? (
                    <Fields>
                      <Input label="Webhook secret" value={form.webhookSecret} onChange={(value) => set("webhookSecret", value)} placeholder={keep?.webhook ? "Unchanged" : undefined} autoComplete="off" spellCheck={false} />
                      <div className="flex flex-wrap items-center gap-3"><Button type="button" variant="outline" size="sm" onClick={() => set("webhookSecret", randomSecret())}>Generate a new secret</Button></div>
                      <p className="text-xs leading-relaxed text-white/50">In GitHub, open Settings, Webhooks, Add webhook. Payload URL <code className="break-all font-mono text-white/80">{base}/api/sync</code>, content type <code className="font-mono text-white/80">application/json</code>, this secret, and the push event. Copy the secret now: Folio does not show it again.</p>
                    </Fields>
                  ) : null}
                </div>
              </>
            ) : null}

            {step === 2 ? (
              <>
                <StepHeader eyebrow="Address" title="Where will people find it?" description="Used for canonical links, the sitemap, feeds and preview images." />
                <div className="grid gap-4">
                  <Fields><Input label="Public URL" value={form.appUrl} onChange={(value) => set("appUrl", value)} placeholder="https://docs.example.com" spellCheck={false} /></Fields>
                  <Switch label="Folio runs behind a reverse proxy" hint="Folio then reads the address from X-Forwarded-Host and X-Forwarded-Proto. Only turn this on if your proxy sets those headers itself." checked={form.behindProxy} onChange={(value) => set("behindProxy", value)} />
                </div>
              </>
            ) : null}

            {step === 3 ? (
              <>
                <StepHeader eyebrow="Optional" title="Protect the admin area." description="Sign in with GitHub opens /admin: sync status, a sync button and these settings. Skip it and there is no admin area. The docs stay public either way." />
                <Fields>
                  <p className="text-xs leading-relaxed text-white/50">Create an OAuth app at github.com/settings/developers with the callback URL <code className="break-all font-mono text-white/80">{base}/api/auth/callback/github</code></p>
                  <Input label="Client ID" value={form.githubClientId} onChange={(value) => set("githubClientId", value)} spellCheck={false} />
                  <Input label="Client secret" type="password" value={form.githubClientSecret} onChange={(value) => set("githubClientSecret", value)} placeholder={keep?.github ? "Unchanged" : undefined} />
                  <Input label="Administrators" value={form.githubAdmins} onChange={(value) => set("githubAdmins", value)} placeholder="your-github-login" />
                </Fields>
              </>
            ) : null}

            {step === 4 ? (
              <>
                <StepHeader eyebrow="Ready" title={editing ? "Save your changes." : "Launch Folio."} description={editing ? "Folio tests the repository, saves the settings and syncs again. Existing secrets stay as they are." : "Folio saves your answers, starts the first sync and shows the site."} />
                <div className="grid gap-4">
                  <dl className={`${glass} grid gap-2.5 text-sm`}>
                    {[["Repository", form.repoUrl || "Not set"], ["Branch", form.subfolder ? `${form.branch} / ${form.subfolder}` : form.branch], ["Access", AUTHS.find((item) => item.id === form.auth)?.name ?? form.auth], ["Sync", form.intervalMinutes === 0 ? "Manual and webhook only" : `Every ${form.intervalMinutes} min${form.webhook ? " and on push" : ""}`], ["Address", form.appUrl], ["Admin sign in", github ? `On · ${form.githubAdmins || "no admin named"}` : "Off"]].map(([label, value]) => (
                      <div key={label} className="flex justify-between gap-4"><dt className="text-white/50">{label}</dt><dd className="truncate text-right font-medium text-white">{value}</dd></div>
                    ))}
                  </dl>
                  {error ? <p role="alert" className="rounded-xl border border-red-400/30 bg-red-400/10 p-3 text-sm text-red-200">{error}</p> : null}
                </div>
              </>
            ) : null}

            <div className="mt-8">
              {step < STEPS.length - 1
                ? <Button size="lg" pressScale={0.98} onClick={() => setStep(step + 1)} disabled={!canContinue}>Continue<ArrowRight aria-hidden /></Button>
                : <Button size="lg" pressScale={0.98} onClick={() => void finish()} disabled={busy !== null}>{busy === "finish" ? <Loader variant="spinner" size={16} className="text-current" label="Working" /> : <Rocket aria-hidden />}{busy === "finish" ? "One moment…" : editing ? "Save" : "Launch"}</Button>}
            </div>
          </motion.div>
        </div>
        <div className="hidden lg:block"><Preview form={form} /></div>
      </main>
    </div>
  );
}
