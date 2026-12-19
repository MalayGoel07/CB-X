import { useEffect, useRef } from "react";
import { BookMarked, FileText, History, X } from "lucide-react";
import CollectionPanel from "./CollectionPanel";
import MemosPanel from "./MemosPanel";
import HistoryPanel from "./HistoryPanel";
import { focusRing } from "./ui";

const SECTIONS = [
  { id: "documents", label: "Documents", Icon: FileText },
  { id: "memos", label: "Memos", Icon: BookMarked },
  { id: "history", label: "History", Icon: History },
];

function CollectionWorkspace({
  apiBase, section, onSectionChange, onClose,
  chats, activeChatId, onSelectChat, onDeleteChat, onClearChats, loading,
}) {
  const dialogRef = useRef(null);
  const current = SECTIONS.find((item) => item.id === section) ?? SECTIONS[0];

  useEffect(() => {
    const onKey = (event) => event.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    dialogRef.current?.focus();
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div
      className="modal-backdrop fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-0 sm:p-4"
      onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="collection-title"
        className="modal-panel flex h-full w-full flex-col overflow-hidden bg-slate-900 shadow-2xl shadow-black/60 outline-none sm:h-[min(680px,90vh)] sm:max-w-[900px] sm:rounded-2xl sm:border sm:border-zinc-700 md:flex-row"
      >
        <aside className="flex shrink-0 flex-col border-b border-zinc-800 md:w-56 md:border-b-0 md:border-r">
          <div className="flex items-center justify-between px-4 pb-2 pt-4 md:pb-4 md:pt-5">
            <h2 id="collection-title" className="text-sm font-semibold text-zinc-100">Collection</h2>
            <button onClick={onClose} aria-label="Close collection" className={`flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 transition-colors hover:text-red-400 ${focusRing}`}>
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
          <nav role="tablist" aria-label="Collection sections" aria-orientation="vertical" className="flex gap-1 px-2 pb-2 md:flex-col md:px-3">
            {SECTIONS.map(({ id, label, Icon }) => {
              const active = section === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  id={`collection-tab-${id}`}
                  data-tour={`collection-${id}`}
                  aria-selected={active}
                  aria-controls="collection-tabpanel"
                  onClick={() => onSectionChange(id)}
                  className={`flex flex-1 items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm transition-colors md:flex-none ${focusRing} ${active ? "bg-slate-800 text-zinc-100" : "text-zinc-400 hover:bg-slate-800/60 hover:text-zinc-200"}`}
                >
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{label}</span>
                </button>
              );
            })}
          </nav>
        </aside>

        <div id="collection-tabpanel" role="tabpanel" aria-labelledby={`collection-tab-${current.id}`} className="min-h-0 min-w-0 flex-1 p-4 sm:p-5">
          {section === "memos" ? (
            <MemosPanel apiBase={apiBase} onClose={onClose} embedded />
          ) : section === "history" ? (
            <HistoryPanel
              chats={chats}
              activeChatId={activeChatId}
              onSelectChat={onSelectChat}
              onDeleteChat={onDeleteChat}
              onClear={onClearChats}
              onClose={onClose}
              loading={loading}
              embedded
            />
          ) : (
            <CollectionPanel apiBase={apiBase} onClose={onClose} embedded />
          )}
        </div>
      </div>
    </div>
  );
}

export default CollectionWorkspace;
