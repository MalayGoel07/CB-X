import { useEffect, useRef, useState } from "react";
import {
  X, Cpu, Route, Search, Code, PenLine, Sigma, Merge, RotateCw, RotateCcw, Laptop, Image as ImageIcon,
  KeyRound, Eye, EyeOff, ChevronDown, Users, Loader2,
} from "lucide-react";
import { isLocalMode, listLocalModels } from "../api/localBase";
import LocalSetup from "./LocalSetup";
import { useToast, focusRing } from "./ui";

/* ---------- static info ---------- */

const PROVIDERS = [
  { id: "openai", label: "OpenAI" },
  { id: "openrouter", label: "OpenRouter" },
  { id: "anthropic", label: "Anthropic" },
  { id: "google", label: "Google" },
  { id: "grok", label: "Grok" },
];
const providerLabel = (id) => PROVIDERS.find((p) => p.id === id)?.label ?? id;

const ROLE_INFO = {
  Router: { Icon: Route, blurb: "The manager. Reads each request and decides which worker handles it." },
  Research: { Icon: Search, blurb: "Looks things up and summarises what it finds." },
  Writer: { Icon: PenLine, blurb: "Drafts text and documents." },
  Coder: { Icon: Code, blurb: "Writes, explains and fixes code." },
  Maths: { Icon: Sigma, blurb: "Handles calculations and step-by-step reasoning." },
  Image: { Icon: ImageIcon, blurb: "Analyzes attached images and extracts visual details." },
  Merger: { Icon: Merge, blurb: "Combines the workers' output into the final answer." },
};
const infoFor = (role) => {
  const exact = ROLE_INFO[role];
  if (exact) return exact;
  const key = Object.keys(ROLE_INFO).find((k) => k.slice(0, 4).toLowerCase() === String(role).slice(0, 4).toLowerCase());
  return ROLE_INFO[key] ?? { Icon: Cpu, blurb: "" };
};

const TABS = [
  { id: "api", label: "API key", Icon: KeyRound, blurb: "Optional. Connect a hosted provider for every worker at once." },
  { id: "workers", label: "Workers", Icon: Users, blurb: "Choose the model each worker uses, or give one worker its own key." },
  { id: "local", label: "Local mode", Icon: Laptop, blurb: "Connect Ollama and select a local model for each worker." },
];

/* ---------- shared bits ---------- */

const field =
  "h-9 w-full min-w-0 rounded-lg border border-zinc-700 bg-slate-950 px-3 text-sm text-zinc-100 outline-none transition-colors placeholder:text-zinc-500 focus:border-blue-500 focus:ring-1 focus:ring-blue-500/40 disabled:cursor-not-allowed disabled:opacity-50";
const toDraft = (list) => Object.fromEntries(list.map((r) => [r.role, r.custom ? r.model : ""]));
const toKeyDraft = (list) => Object.fromEntries(list.map((r) => [r.role, r.key || ""]));
const toProviderDraft = (list) => Object.fromEntries(list.map((r) => [r.role, r.provider || "openai"]));

const req = async (url, opts = {}) => {
  const r = await fetch(url, {
    ...opts,
    headers: { Authorization: `Bearer ${localStorage.getItem("token")}`, ...(opts.body && { "Content-Type": "application/json" }) },
  });
  const d = await r.json().catch(() => null);
  if (!r.ok) throw new Error(d?.detail ?? `HTTP ${r.status}`);
  if (d === null) throw new Error("Server returned a non-JSON response");
  return d;
};

function ProviderSelect({ id, value, onChange, label }) {
  return (
    <select id={id} value={value} onChange={(e) => onChange(e.target.value)} aria-label={label} className={`${field} sm:w-40 sm:shrink-0`}>
      {PROVIDERS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
    </select>
  );
}

function SecretInput({ id, value, onChange, placeholder, label }) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="relative min-w-0 flex-1">
      <input
        id={id}
        type={visible ? "text" : "password"}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={label}
        autoComplete="off"
        spellCheck={false}
        className={`${field} pr-10 font-mono text-xs`}
      />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        aria-label={visible ? "Hide key" : "Show key"}
        aria-pressed={visible}
        className={`absolute right-1 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md text-zinc-400 transition-colors hover:text-zinc-100 ${focusRing}`}
      >
        {visible ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
      </button>
    </div>
  );
}

const Chip = ({ tone = "muted", children }) => {
  const tones = {
    muted: "bg-slate-800 text-zinc-400",
    ok: "bg-emerald-500/10 text-emerald-300",
    info: "bg-cyan-500/10 text-cyan-300",
  };
  return <span className={`rounded-full px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide ${tones[tone]}`}>{children}</span>;
};

/* ---------- main ---------- */

function ModelsPanel({ apiBase, onClose, onGuide, initialTab = "api" }) {
  const toast = useToast();
  const localMode = isLocalMode();
  const dialogRef = useRef(null);
  const closeTimer = useRef();

  const [tab, setTab] = useState(initialTab);
  const [closing, setClosing] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  const [rows, setRows] = useState([]);
  const [draft, setDraft] = useState({}); // role -> model text, "" = default
  const [keyDraft, setKeyDraft] = useState({});
  const [providerDraft, setProviderDraft] = useState({});
  const [commonKey, setCommonKey] = useState("");
  const [commonProvider, setCommonProvider] = useState("openai");
  const [saved, setSaved] = useState({ commonKey: "", commonProvider: "openai" });
  const [openKeys, setOpenKeys] = useState({}); // role -> user expanded the per-worker key
  const [installed, setInstalled] = useState([]);
  const [status, setStatus] = useState("loading"); // loading | ready | error
  const [tick, setTick] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const apply = (m) => {
    setRows(m.models);
    setDraft(toDraft(m.models));
    setKeyDraft(toKeyDraft(m.models));
    setProviderDraft(toProviderDraft(m.models));
    setCommonKey(m.common_key || "");
    setCommonProvider(m.common_provider || "openai");
    setSaved({ commonKey: m.common_key || "", commonProvider: m.common_provider || "openai" });
  };

  useEffect(() => {
    let off = false;
    Promise.all([
      req(`${apiBase}/me/models`),
      localMode ? listLocalModels().catch(() => []) : Promise.resolve([]),
    ])
      .then(([m, i]) => {
        if (off) return;
        apply(m);
        setInstalled(i);
        setStatus("ready");
      })
      .catch((e) => { if (!off) { console.error("Failed to load models:", e); setStatus("error"); } });
    return () => { off = true; };
  }, [apiBase, localMode, tick]);

  const retry = () => { setStatus("loading"); setTick((t) => t + 1); };

  /* ----- derived ----- */
  const ownKey = (role) => (keyDraft[role] ?? "").trim();
  const hasApiKey = (role) => Boolean(commonKey.trim() || ownKey(role));
  const savedDraft = toDraft(rows);
  const dirty =
    commonKey.trim() !== saved.commonKey ||
    (commonKey.trim() !== "" && commonProvider !== saved.commonProvider) ||
    rows.some((r) =>
      (draft[r.role] ?? "").trim() !== (savedDraft[r.role] ?? "") ||
      ownKey(r.role) !== (r.key || "") ||
      (ownKey(r.role) !== "" && (providerDraft[r.role] || "openai") !== (r.provider || "openai")),
    );
  const ownKeyCount = rows.filter((r) => ownKey(r.role)).length;

  /* ----- closing (animated, asks before discarding edits) ----- */
  useEffect(() => () => clearTimeout(closeTimer.current), []);
  const finishClose = () => {
    setClosing(true);
    closeTimer.current = setTimeout(onClose, 160);
  };
  const requestClose = () => (dirty && !saving ? setConfirmDiscard(true) : finishClose());

  useEffect(() => {
    const opener = document.activeElement;
    dialogRef.current?.focus();
    return () => opener?.focus?.();
  }, []);

  const requestCloseRef = useRef(requestClose);
  useEffect(() => { requestCloseRef.current = requestClose; });
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        if (confirmDiscard) setConfirmDiscard(false);
        else requestCloseRef.current();
        return;
      }
      if (e.key !== "Tab" || !dialogRef.current) return;
      const nodes = [...dialogRef.current.querySelectorAll("button, input, select, [href], [tabindex]:not([tabindex='-1'])")]
        .filter((n) => !n.disabled && n.offsetParent !== null);
      if (!nodes.length) return;
      const first = nodes[0];
      const last = nodes[nodes.length - 1];
      if (!dialogRef.current.contains(document.activeElement)) { e.preventDefault(); first.focus(); }
      else if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [confirmDiscard]);

  /* ----- save ----- */
  const save = async () => {
    setSaving(true);
    setError("");
    try {
      const keys = Object.fromEntries(rows.map((r) => [r.role, { key: keyDraft[r.role] || "", provider: providerDraft[r.role] || "openai" }]));
      const d = await req(`${apiBase}/me/models`, {
        method: "PUT",
        body: JSON.stringify({ models: draft, keys, common_key: commonKey, common_provider: commonProvider }),
      });
      apply(d);
      toast("Models saved");
    } catch (e) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  };

  /* ----- sections ----- */
  const apiTab = (
    <div className="space-y-4">
      <section data-tour="common-key" className="rounded-xl border border-zinc-700 bg-slate-950 p-4">
        <h3 className="flex items-center gap-2 text-sm font-medium text-zinc-100">
          <KeyRound className="h-4 w-4 text-blue-400" aria-hidden="true" /> Provider and key
        </h3>
        <p className="mt-1 text-xs text-zinc-400">
          You never need a key. Add one only if you want your workers to run on a hosted model.
        </p>
        <div className="mt-3 flex flex-col gap-2 sm:flex-row">
          <ProviderSelect id="common-provider" value={commonProvider} onChange={setCommonProvider} label="Provider" />
          <SecretInput id="common-key" value={commonKey} onChange={setCommonKey} placeholder="Paste your API key" label="API key" />
        </div>
        <div className="mt-3 flex items-center justify-between gap-3">
          <p role="status" className="flex items-center gap-2 text-xs text-zinc-400">
            <span className={`h-2 w-2 shrink-0 rounded-full ${commonKey.trim() ? "bg-emerald-400" : "bg-zinc-600"}`} aria-hidden="true" />
            {commonKey.trim()
              ? `Connected to ${providerLabel(commonProvider)}. Every worker uses this key.`
              : "No key added. Workers use their default models."}
          </p>
          {commonKey && (
            <button
              type="button"
              onClick={() => setCommonKey("")}
              className={`shrink-0 rounded-md px-1.5 py-1 text-xs text-zinc-400 transition-colors hover:text-red-400 ${focusRing}`}
            >
              Remove key
            </button>
          )}
        </div>
      </section>
      <p className="px-1 text-xs text-zinc-400">
        Need a different provider for one worker? Set its own key on the{" "}
        <button type="button" onClick={() => setTab("workers")} className={`rounded text-cyan-300 underline underline-offset-2 hover:text-cyan-200 ${focusRing}`}>Workers</button> tab.
      </p>
    </div>
  );

  const workersTab = rows.length === 0 ? (
    <p className="rounded-xl border border-zinc-800 bg-slate-950 p-4 text-sm text-zinc-400">No workers are configured.</p>
  ) : (
    <ul className="space-y-3">
      {rows.map(({ role, default: def, custom }) => {
        const { Icon, blurb } = infoFor(role);
        const value = draft[role] ?? "";
        const own = ownKey(role);
        const keyed = hasApiKey(role);
        const staleLocalModel = localMode && !keyed && Boolean(value) && !installed.includes(value);
        const displayedValue = staleLocalModel ? "" : value;
        const expanded = openKeys[role] || Boolean(own);
        const options = [...new Set([(localMode && def && installed.includes(def) ? def : ""), ...(localMode ? installed : []), (!staleLocalModel ? value : "")].filter(Boolean))];
        return (
          <li key={role} className="rounded-xl border border-zinc-700 bg-slate-950 p-3.5">
            <div className="flex items-start gap-3">
              <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-800 text-blue-400">
                <Icon className="h-4 w-4" aria-hidden="true" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <label htmlFor={`m-${role}`} className="text-sm font-medium text-zinc-100">{role}</label>
                  {own ? <Chip tone="info">Own key · {providerLabel(providerDraft[role] || "openai")}</Chip>
                    : commonKey.trim() ? <Chip tone="ok">Shared key</Chip>
                    : custom && !staleLocalModel ? <Chip tone="info">Custom model</Chip> : null}
                </div>
                {blurb && <p className="mt-0.5 text-xs text-zinc-400">{blurb}</p>}
              </div>
            </div>

            <div className="mt-3 flex items-center gap-1.5">
              {keyed ? (
                <input
                  id={`m-${role}`}
                  value={displayedValue}
                  onChange={(e) => setDraft((d) => ({ ...d, [role]: e.target.value }))}
                  placeholder="Provider default model"
                  spellCheck={false}
                  autoComplete="off"
                  className={`${field} font-mono text-xs`}
                />
              ) : (
                <select
                  id={`m-${role}`}
                  value={displayedValue}
                  onChange={(e) => setDraft((d) => ({ ...d, [role]: e.target.value }))}
                  className={`${field} font-mono text-xs`}
                >
                  <option value="">No model selected</option>
                  {options.map((m) => <option key={m} value={m}>{m}</option>)}
                </select>
              )}
              <button
                type="button"
                onClick={() => setDraft((d) => ({ ...d, [role]: "" }))}
                disabled={!value}
                aria-label={`Reset ${role} to default`}
                title="Reset to default"
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-zinc-400 transition-colors hover:text-cyan-300 disabled:cursor-not-allowed disabled:opacity-40 ${focusRing}`}
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
            {staleLocalModel && <p role="status" className="mt-2 text-xs text-amber-300">A saved model is not installed locally. Choose an installed model or reset this setting.</p>}

            <button
              type="button"
              onClick={() => setOpenKeys((o) => ({ ...o, [role]: !expanded }))}
              aria-expanded={expanded}
              className={`mt-2.5 inline-flex items-center gap-1 rounded text-xs text-zinc-400 transition-colors hover:text-zinc-100 ${focusRing}`}
            >
              <ChevronDown className={`h-3.5 w-3.5 transition-transform motion-reduce:transition-none ${expanded ? "rotate-180" : ""}`} aria-hidden="true" />
              {expanded ? "Hide key options" : `Use a different key for ${role}`}
            </button>

            {expanded && (
              <div className="mt-2 flex flex-col gap-2 sm:flex-row">
                <ProviderSelect
                  id={`p-${role}`}
                  value={providerDraft[role] || "openai"}
                  onChange={(v) => setProviderDraft((d) => ({ ...d, [role]: v }))}
                  label={`${role} provider`}
                />
                <SecretInput
                  id={`k-${role}`}
                  value={keyDraft[role] ?? ""}
                  onChange={(v) => setKeyDraft((d) => ({ ...d, [role]: v }))}
                  placeholder={`Key for ${role} only`}
                  label={`${role} API key`}
                />
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );

  const current = TABS.find((t) => t.id === tab);

  return (
    <div
      className="modal-backdrop fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-0 sm:p-4"
      data-closing={closing || undefined}
      onMouseDown={(e) => { if (e.target === e.currentTarget) requestClose(); }}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="models-title"
        data-tour="models-panel"
        className="modal-panel flex h-full w-full flex-col overflow-hidden bg-slate-900 shadow-2xl shadow-black/60 outline-none sm:h-[min(600px,90vh)] sm:max-w-[720px] sm:rounded-2xl sm:border sm:border-zinc-700 md:flex-row"
      >
        <div className="flex shrink-0 flex-col border-b border-zinc-800 md:w-52 md:border-b-0 md:border-r">
          <h2 id="models-title" className="px-4 pb-1 pt-4 text-sm font-semibold text-zinc-100 md:pb-3 md:pt-5">Models &amp; API</h2>
          <div role="tablist" aria-label="Models and API sections" aria-orientation="vertical" className="flex gap-1 px-2 pb-2 md:flex-col md:px-3 md:pb-3">
            {TABS.map(({ id, label, Icon }) => {
              const active = tab === id;
              const connected = id === "api" && saved.commonKey;
              return (
                <button
                  key={id}
                  role="tab"
                  id={`tab-${id}`}
                  data-tour={id === "local" ? "model-local-tab" : undefined}
                  aria-selected={active}
                  aria-controls="models-tabpanel"
                  onClick={() => setTab(id)}
                  className={`flex flex-1 items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm transition-colors md:flex-none ${focusRing} ${
                    active ? "bg-slate-800 text-zinc-100" : "text-zinc-400 hover:bg-slate-800/60 hover:text-zinc-200"
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="flex-1">{label}</span>
                  {connected && <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" title="Key saved" aria-label="Key saved" />}
                  {id === "workers" && ownKeyCount > 0 && <span className="text-[10px] text-zinc-500">{ownKeyCount}</span>}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          <header className="flex shrink-0 items-start justify-between gap-3 px-5 pb-3 pt-4 md:pt-5">
            <div className="min-w-0">
              <h3 className="text-base font-semibold text-zinc-100">{current.label}</h3>
              <p className="mt-0.5 text-xs text-zinc-400">{current.blurb}</p>
            </div>
            <button
              type="button"
              onClick={requestClose}
              aria-label="Close models and API settings"
              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-zinc-400 transition-colors hover:text-red-400 ${focusRing}`}
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </header>

          <div id="models-tabpanel" role="tabpanel" aria-labelledby={`tab-${tab}`} className="models-scrollbar min-h-0 flex-1 overflow-y-auto px-5 pb-5">
            {tab === "local" ? (
              <LocalSetup embedded onClose={() => setTab("workers")} onGuide={onGuide} />
            ) : status === "loading" && (
              <div className="space-y-3" aria-busy="true" aria-label="Loading models">
                {[0, 1, 2].map((i) => <div key={i} className="h-24 animate-pulse rounded-xl bg-slate-950 motion-reduce:animate-none" />)}
              </div>
            )}
            {tab !== "local" && status === "error" && (
              <div role="alert" className="rounded-xl border border-red-500/30 bg-red-500/10 p-4">
                <p className="text-sm text-red-400">Unable to load your model settings.</p>
                <button onClick={retry} className={`mt-2 inline-flex items-center gap-1.5 rounded text-xs text-zinc-300 transition-colors hover:text-cyan-300 ${focusRing}`}>
                  <RotateCw className="h-3.5 w-3.5" aria-hidden="true" /> Try again
                </button>
              </div>
            )}
            {tab !== "local" && status === "ready" && (tab === "api" ? apiTab : workersTab)}
          </div>

          {tab !== "local" && status === "ready" && (
            <footer className="shrink-0 border-t border-zinc-800 px-5 py-3">
              {confirmDiscard ? (
                <div role="alertdialog" aria-label="Discard unsaved changes" className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-sm text-zinc-200">Discard your unsaved changes?</p>
                  <div className="flex gap-2">
                    <button onClick={() => setConfirmDiscard(false)} className={`rounded-xl border border-zinc-600 px-3 py-1.5 text-xs text-zinc-200 transition-colors hover:border-blue-500 ${focusRing}`}>
                      Keep editing
                    </button>
                    <button onClick={finishClose} className="rounded-xl border border-red-500/60 bg-red-500/10 px-3 py-1.5 text-xs font-medium text-red-300 transition-colors hover:bg-red-500/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400">
                      Discard
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex items-center justify-between gap-3">
                  <p role={error ? "alert" : "status"} className={`min-w-0 truncate text-xs ${error ? "text-red-400" : "text-zinc-400"}`} title={error || undefined}>
                    {error || (dirty ? "You have unsaved changes." : "No unsaved changes.")}
                  </p>
                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      onClick={requestClose}
                      className={`rounded-xl border border-zinc-600 px-3.5 py-2 text-sm text-zinc-200 transition-colors hover:border-blue-500 ${focusRing}`}
                    >
                      {dirty ? "Cancel" : "Close"}
                    </button>
                    <button
                      onClick={save}
                      disabled={!dirty || saving}
                      className="inline-flex items-center gap-2 rounded-xl border border-sky-200/40 bg-sky-300/80 px-4 py-2 text-sm font-semibold text-slate-950 transition-colors hover:bg-sky-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-200 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      {saving && <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />}
                      {saving ? "Saving…" : "Save changes"}
                    </button>
                  </div>
                </div>
              )}
            </footer>
          )}
        </div>
      </div>
    </div>
  );
}

export default ModelsPanel;
