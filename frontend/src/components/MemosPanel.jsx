import { useCallback, useEffect, useState } from "react";
import { BookMarked, Trash2, X } from "lucide-react";
import { authHeaders, handleUnauthorized } from "../api/auth";
import { ConfirmButton, iconBtn } from "./ui";

function MemosPanel({ apiBase, onClose, embedded = false }) {
  const [memos, setMemos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadMemos = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch(`${apiBase}/me/memos`, { headers: authHeaders() });
      if (handleUnauthorized(response)) return;
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || `Failed to load memos: ${response.status}`);
      setMemos(Array.isArray(data.memos) ? data.memos : []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load memos.");
    } finally {
      setLoading(false);
    }
  }, [apiBase]);

  useEffect(() => {
    loadMemos();
    const onKey = (event) => event.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [loadMemos, onClose]);

  const deleteMemo = async (id) => {
    setError("");
    try {
      const response = await fetch(`${apiBase}/me/memos/${encodeURIComponent(id)}`, {
        method: "DELETE",
        headers: authHeaders(),
      });
      if (handleUnauthorized(response)) return;
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || `Failed to delete memo: ${response.status}`);
      setMemos((current) => current.filter((memo) => memo.id !== id));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not delete memo.");
    }
  };

  return (
    <div className={`box-border flex h-full w-full flex-col overflow-hidden ${embedded ? "" : "border-r border-zinc-800 bg-slate-900 p-5 backdrop-blur-xl"}`}>
      <div className="flex items-center justify-between py-2">
        <span className="text-[18px] font-medium uppercase tracking-widest text-blue-500">Memos <span className="text-xs tracking-normal text-zinc-500">{memos.length}/50</span></span>
        {!embedded && <button onClick={onClose} aria-label="Close memos" className={`${iconBtn} hover:text-red-400`}>
          <X className="h-4 w-4" aria-hidden="true" />
        </button>}
      </div>
      <p className="mb-3 text-xs text-zinc-400">Saved chat summaries for future reference. New memos replace the oldest after 50.</p>
      {error && <p role="alert" className="mb-3 text-sm text-red-400">{error}</p>}
      <div className="min-h-0 flex-1 overflow-y-auto pr-2">
        {loading && <p role="status" className="text-sm text-zinc-400">Loading memos…</p>}
        {!loading && memos.length === 0 && !error && (
          <div className="rounded-2xl border border-zinc-800 bg-slate-950 p-4 text-center">
            <BookMarked className="mx-auto mb-2 h-5 w-5 text-zinc-500" aria-hidden="true" />
            <p className="text-sm text-zinc-300">No memos yet.</p>
            <p className="mt-1 text-xs text-zinc-500">Type /memorize in a chat to save its summary.</p>
          </div>
        )}
        <ul className="space-y-3">
          {memos.map((memo) => (
            <li key={memo.id} className="rounded-2xl border border-zinc-700 bg-slate-950 p-3">
              <div className="mb-2 flex items-center justify-between gap-2">
                <time className="text-[11px] text-zinc-500" dateTime={new Date(memo.created).toISOString()}>
                  {new Date(memo.created).toLocaleString()}
                </time>
                <ConfirmButton onConfirm={() => deleteMemo(memo.id)} label="Delete memo" disabled={loading}>
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </ConfirmButton>
              </div>
              <p className="whitespace-pre-wrap break-words text-sm leading-6 text-zinc-200">{memo.content}</p>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

export default MemosPanel;
