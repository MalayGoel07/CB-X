import { useEffect, useRef, useState } from "react";
import { Paperclip, SendHorizontal, Square, X, FileText, Image as ImageIcon, Upload } from "lucide-react";

const MAX_ATTACHMENT_SIZE = 10 * 1024 * 1024;
const MAX_ATTACHMENTS = 5;
const MAX_INPUT_HEIGHT = 160;
const SLASH_COMMANDS = [
  { command: "/usememo", description: "Answer a query using relevant saved memo passages", example: "/usememo What are my project constraints?" },
  { command: "/memorize", description: "Save a summary of this chat to your memos", example: "/memorize" },
  { command: "/calc", description: "Calculate an expression", example: "/calc (2400*0.85)*1.05" },
  { command: "/time", description: "Get the current time", example: "/time [timezone]" },
];
const ALLOWED_EXTENSIONS = new Set([
  ".jpg", ".jpeg", ".png", ".webp", ".gif", ".bmp",
  ".pdf", ".docx", ".txt", ".md", ".py", ".js", ".json", ".csv", ".html", ".css",
]);

const focusRing = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400";

const getExtension = (name) => {
  const dot = name.lastIndexOf(".");
  return dot === -1 ? "" : name.slice(dot).toLowerCase();
};

function InputBar({
  input,
  onChange,
  onSend,
  onStop,
  loading,
  attachments,
  onAttachmentsChange,
  attachmentError,
  onAttachmentError,
  executionMode,
  onExecutionModeChange,
  busy = false,
  locked = false,
}) {
  const fileInputRef = useRef(null);
  const textareaRef = useRef(null);
  const [dragging, setDragging] = useState(false);
  const [activeCommandIndex, setActiveCommandIndex] = useState(0);
  const [commandSuggestionsDismissed, setCommandSuggestionsDismissed] = useState(false);

  const canSend = !loading && !busy && !locked && (input.trim() !== "" || attachments.length > 0);
  const commandMatch = input.match(/^\s*\/([^\s]*)$/);
  const commandSuggestions = commandMatch
    ? SLASH_COMMANDS.filter(({ command }) => command.slice(1).startsWith(commandMatch[1].toLowerCase()))
    : [];
  const showCommandSuggestions = !loading && !busy && !locked && !commandSuggestionsDismissed && commandSuggestions.length > 0;
  const selectedCommandIndex = Math.min(activeCommandIndex, commandSuggestions.length - 1);

  // Grow the textarea with its content, up to a maximum height.
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, MAX_INPUT_HEIGHT)}px`;
  }, [input]);

  const processFiles = (selectedFiles) => {
    if (loading || busy || locked || selectedFiles.length === 0) return;
    onAttachmentError("");

    const unsupported = selectedFiles.find((file) => !ALLOWED_EXTENSIONS.has(getExtension(file.name)));
    if (unsupported) {
      onAttachmentError(`Unsupported file type: ${unsupported.name}`);
      return;
    }
    const oversized = selectedFiles.find((file) => file.size > MAX_ATTACHMENT_SIZE);
    if (oversized) {
      onAttachmentError(`${oversized.name} exceeds the 10 MB file limit.`);
      return;
    }
    if (attachments.length + selectedFiles.length > MAX_ATTACHMENTS) {
      onAttachmentError(`Attach no more than ${MAX_ATTACHMENTS} files.`);
      return;
    }
    onAttachmentsChange([...attachments, ...selectedFiles]);
  };

  const handleFileInput = (event) => {
    const selectedFiles = Array.from(event.target.files ?? []);
    event.target.value = "";
    processFiles(selectedFiles);
  };

  const removeFile = (indexToRemove) => {
    onAttachmentsChange(attachments.filter((_, index) => index !== indexToRemove));
    onAttachmentError("");
  };

  const selectCommand = (command) => {
    const nextInput = `${command} `;
    onChange(nextInput);
    setActiveCommandIndex(0);
    requestAnimationFrame(() => {
      textareaRef.current?.focus();
      textareaRef.current?.setSelectionRange(nextInput.length, nextInput.length);
    });
  };

  const handleKeyDown = (e) => {
    if (showCommandSuggestions && e.key === "ArrowDown") {
      e.preventDefault();
      setActiveCommandIndex((index) => (index + 1) % commandSuggestions.length);
      return;
    }
    if (showCommandSuggestions && e.key === "ArrowUp") {
      e.preventDefault();
      setActiveCommandIndex((index) => (index - 1 + commandSuggestions.length) % commandSuggestions.length);
      return;
    }
    if (showCommandSuggestions && ((e.key === "Tab" && !e.shiftKey) || (e.key === "Enter" && !e.shiftKey))) {
      e.preventDefault();
      selectCommand(commandSuggestions[selectedCommandIndex].command);
      return;
    }
    if (showCommandSuggestions && e.key === "Escape") {
      e.preventDefault();
      setCommandSuggestionsDismissed(true);
      return;
    }

    // Enter sends; Shift+Enter adds a new line; ignore Enter while an IME is composing.
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      if (canSend) onSend();
    }
  };

  const handlePaste = (e) => {
    const files = Array.from(e.clipboardData?.files ?? []);
    if (files.length > 0) {
      e.preventDefault();
      processFiles(files);
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setDragging(false);
    processFiles(Array.from(e.dataTransfer?.files ?? []));
  };

  return (
    <div
      data-tour="input"
      onDragOver={(e) => {
        e.preventDefault();
        if (!loading && !locked) setDragging(true);
      }}
      onDragLeave={(e) => {
        // Ignore leave events fired when moving over a child element.
        if (!e.currentTarget.contains(e.relatedTarget)) setDragging(false);
      }}
      onDrop={handleDrop}
      className={`input-bar relative flex w-full max-w-[800px] flex-col gap-2 rounded-[24px] border px-3 py-2 shadow-2xl backdrop-blur-xl transition-all duration-300 focus-within:border-blue-500 focus-within:bg-slate-950 hover:border-blue-500 motion-reduce:transition-none ${
        dragging
          ? "border-dashed border-cyan-400 bg-cyan-500/10"
          : "border-slate-900 bg-slate-900 hover:bg-slate-950"
      }`}
    >
      {showCommandSuggestions && (
        <div
          id="slash-command-options"
          role="listbox"
          aria-label="Slash commands"
          className="absolute bottom-full left-12 z-30 mb-2 w-80 max-w-[calc(100vw-2rem)] overflow-hidden rounded-xl border border-slate-700 bg-slate-950/95 p-1.5 shadow-2xl shadow-black/40 backdrop-blur-xl"
        >
          <p className="px-2.5 pb-1.5 pt-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
            Commands
          </p>
          {commandSuggestions.map(({ command, description, example }, index) => (
            <button
              key={command}
              id={`slash-command-${command.slice(1)}`}
              type="button"
              role="option"
              aria-selected={index === selectedCommandIndex}
              onMouseEnter={() => setActiveCommandIndex(index)}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => selectCommand(command)}
              className={`flex w-full flex-col items-start gap-0.5 rounded-lg px-2.5 py-2 text-left transition-colors ${
                index === selectedCommandIndex ? "bg-slate-800 text-white" : "text-zinc-300 hover:bg-slate-800/70"
              }`}
            >
              <span className="flex items-center gap-2 text-sm">
                <span className="font-mono font-semibold text-cyan-300">{command}</span>
                <span className="text-xs text-zinc-400">{description}</span>
              </span>
              <span className="pl-0.5 font-mono text-[11px] text-zinc-500">{example}</span>
            </button>
          ))}
          <p className="px-2.5 pb-1 pt-1.5 text-[10px] text-zinc-500">
            Use ↑↓ to navigate · Enter to insert · Esc to close
          </p>
        </div>
      )}

      {dragging && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center gap-2 rounded-[24px] bg-slate-950/80 text-sm font-medium text-cyan-300"
        >
          <Upload className="h-4 w-4" />
          Drop files to attach
        </div>
      )}

      {attachments.length > 0 && (
        <ul className="flex flex-wrap gap-2" aria-label="Attached files">
          {attachments.map((file, index) => {
            const Icon = file.type?.startsWith("image/") ? ImageIcon : FileText;
            return (
              <li
                key={`${file.name}-${index}`}
                className="flex max-w-full items-center gap-1.5 rounded-lg bg-slate-800 py-1 pl-2 pr-1 text-xs text-zinc-300"
              >
                <Icon className="h-3.5 w-3.5 shrink-0 text-zinc-400" aria-hidden="true" />
                <span className="max-w-[220px] truncate">{file.name}</span>
                <button
                  type="button"
                  onClick={() => removeFile(index)}
                  disabled={loading || busy || locked}
                  aria-label={`Remove ${file.name}`}
                  className={`flex h-5 w-5 items-center justify-center rounded text-zinc-400 transition-colors hover:text-red-400 disabled:opacity-40 ${focusRing}`}
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {attachmentError && (
        <p role="alert" className="text-xs text-red-400">
          {attachmentError}
        </p>
      )}
      {busy && <p role="status" className="text-xs text-zinc-400">Searching relevant memo passages…</p>}

      <div className="flex items-end gap-2">
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept="image/*,.pdf,.docx,.txt,.md,.py,.js,.json,.csv,.html,.css"
          onChange={handleFileInput}
          disabled={loading || busy || locked}
          className="hidden"
          tabIndex={-1}
        />
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={loading || busy || locked}
          aria-label="Attach images or files"
          title="Attach images or files (or drop them here)"
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-zinc-700 text-zinc-300 transition-colors hover:border-cyan-500 hover:text-cyan-300 disabled:cursor-not-allowed disabled:opacity-40 ${focusRing}`}
        >
          <Paperclip className="h-4 w-4" aria-hidden="true" />
        </button>

        <textarea
          ref={textareaRef}
          rows={1}
          value={input}
          onChange={(e) => {
            onChange(e.target.value);
            setActiveCommandIndex(0);
            setCommandSuggestionsDismissed(false);
          }}
          onKeyDown={handleKeyDown}
          onPaste={handlePaste}
          disabled={loading || busy || locked}
          placeholder={locked ? "Chat limit reached — continue in a new chat." : "Message CB-X…"}
          aria-label="Message"
          aria-expanded={showCommandSuggestions}
          aria-controls={showCommandSuggestions ? "slash-command-options" : undefined}
          aria-activedescendant={
            showCommandSuggestions ? `slash-command-${commandSuggestions[selectedCommandIndex].command.slice(1)}` : undefined
          }
          autoFocus
          className="min-w-0 flex-1 resize-none self-center bg-transparent py-2 text-sm leading-5 text-white outline-none placeholder:text-zinc-500"
        />

        <select
          data-tour="mode"
          value={executionMode}
          onChange={(e) => onExecutionModeChange(e.target.value)}
          disabled={loading || busy || locked}
          aria-label="Choose model source"
          title="Run the workers on the cloud API or on your own Ollama"
          className={`h-9 shrink-0 rounded-lg border border-zinc-700 bg-slate-950 px-2 text-xs text-zinc-300 outline-none focus:border-cyan-500 disabled:opacity-40 ${focusRing}`}
        >
          <option value="api">Cloud API</option>
          <option value="local">My Ollama</option>
        </select>

        <button
          type="button"
          onClick={loading ? onStop : onSend}
          disabled={loading ? !onStop : !canSend}
          aria-label={loading ? "Stop generating" : "Send message"}
          className={`flex h-9 shrink-0 items-center justify-center gap-2 rounded-xl px-5 text-sm font-semibold transition-all duration-200 motion-reduce:transition-none disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 ${
            loading
              ? "border border-zinc-600 bg-slate-800 text-zinc-100 hover:border-red-400 hover:text-red-300 focus-visible:ring-red-400"
              : "bg-gradient-to-r from-slate-400 to-slate-500 text-slate-950 shadow-lg shadow-slate-950/30 hover:from-slate-300 hover:to-slate-400 active:scale-95 focus-visible:ring-slate-300 disabled:shadow-none"
          }`}
        >
          {loading ? (
            <>Stop<Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" /></>
          ) : (
            <>Send<SendHorizontal className="h-3.5 w-3.5" aria-hidden="true" /></>
          )}
        </button>
      </div>
    </div>
  );
}

export default InputBar;
