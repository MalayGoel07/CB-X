const STATES = {
  online: { dot: "bg-emerald-400", pulse: false, label: "Connected", hint: "Backend is reachable and your chats are syncing." },
  connecting: { dot: "bg-amber-400", pulse: true, label: "Connecting…", hint: "Loading your chats from the server." },
  offline: {
    dot: "bg-red-400",
    pulse: false,
    label: "Offline",
    hint: "Your chats may not be saved. Check your connection and try again.",
  },
};

const MODES = {
  api: "Cloud API",
  local: "My Ollama",
};

function TopBar({ status = "online", detail, mode = "api" }) {
  const s = STATES[status] ?? STATES.online;

  return (
    <header className="flex w-full items-center justify-between gap-3">
      <div className="flex min-w-0 items-baseline gap-3">
        <h1 className="text-[22px] font-extrabold bg-gradient-to-r from-slate-300 via-slate-400 to-blue-400 bg-clip-text text-transparent">
          CB-X
        </h1>
        <span className="hidden truncate text-xs text-zinc-500 sm:inline">Manager · routes each request to the right specialist</span>
      </div>

      <div className="flex shrink-0 items-center gap-2 rounded-full border border-zinc-800 bg-slate-900 py-1 pl-3 pr-3 text-xs text-zinc-300">
        <span
          role="status"
          tabIndex={0}
          aria-label={`${s.label}. ${s.hint}`}
          className="group relative flex items-center gap-2 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
        >
          <span
            aria-hidden="true"
            className={`h-2 w-2 rounded-full transition-colors ${s.dot} ${s.pulse ? "animate-pulse motion-reduce:animate-none" : ""}`}
          />
          {s.label}
          <span
            role="tooltip"
            className="pointer-events-none absolute right-0 top-full z-50 mt-3 w-max max-w-[260px] rounded-md border border-zinc-700 bg-slate-950 px-2.5 py-1.5 text-left text-xs text-zinc-200 opacity-0 shadow-lg transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100 motion-reduce:transition-none"
          >
            <span className="block font-medium">{s.label}</span>
            <span className="block text-zinc-400">{s.hint}</span>
            {status === "offline" && detail && <span className="mt-1 block font-mono text-[11px] text-red-300">{detail}</span>}
          </span>
        </span>
        <span className="h-3 w-px bg-zinc-700" aria-hidden="true" />
        <span className="text-zinc-400">{MODES[mode] ?? MODES.api}</span>
      </div>
    </header>
  );
}

export default TopBar;
