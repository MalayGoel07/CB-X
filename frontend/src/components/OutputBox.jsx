import { useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { ArrowLeft, ArrowRight, Check, Copy, Download, Eye, EyeOff, FileText, Loader2, RotateCw, Route, Search, PenLine, Code, Sigma, Image as ImageIcon, Paperclip } from "lucide-react";
import Preview from "./Preview";

const WORKERS = [
  { label: "Research", Icon: Search },
  { label: "Writing", Icon: PenLine },
  { label: "Code", Icon: Code },
  { label: "Maths", Icon: Sigma },
];
const focusRing = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400";
const ico = "h-3.5 w-3.5 shrink-0";
const hasTokens = Number.isSafeInteger;

function useCopy(text) {
  const [copied, setCopied] = useState(false);
  const timer = useRef();
  useEffect(() => () => clearTimeout(timer.current), []);
  const copy = () => {
    if (!text) return;
    navigator.clipboard.writeText(text).then(() => {
      setCopied(true);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(false), 1800);
    }).catch(() => {});
  };
  return [copied, copy];
}

const CopyIcon = ({ copied }) => {
  const Icon = copied ? Check : Copy;
  return <Icon className={ico} aria-hidden="true" />;
};

/* ---------- Markdown ---------- */

function CodeBlock({ children }) {
  const child = Array.isArray(children) ? children[0] : children;
  const code = String(child?.props?.children ?? "").replace(/\n$/, "");
  const language = /language-(\w+)/.exec(child?.props?.className || "")?.[1];
  const [copied, copy] = useCopy(code);
  const download = () => {
    const url = URL.createObjectURL(new Blob([code], { type: "text/plain" }));
    Object.assign(document.createElement("a"), { href: url, download: "index.html" }).click();
    URL.revokeObjectURL(url);
  };
  return (
    <div className="overflow-hidden rounded-xl border border-zinc-700 bg-slate-950">
      <div className="flex items-center justify-between border-b border-zinc-800 px-3 py-1.5">
        <span className="font-mono text-xs text-zinc-400">{language || "code"}</span>
        <div className="flex items-center gap-3">
          <button onClick={copy} className={`inline-flex items-center gap-1.5 rounded text-xs transition-colors ${focusRing} ${copied ? "text-green-400" : "text-zinc-400 hover:text-zinc-200"}`}>
            <CopyIcon copied={copied} />{copied ? "Copied" : "Copy"}
          </button>
          <button onClick={download} className={`inline-flex items-center gap-1.5 rounded text-xs text-zinc-400 transition-colors hover:text-zinc-200 ${focusRing}`}>
            <Download className={ico} aria-hidden="true" />Download
          </button>
        </div>
      </div>
      <pre className="overflow-x-auto p-3 font-mono text-[13px] leading-6 text-zinc-100"><code>{code}</code></pre>
    </div>
  );
}

// react-markdown passes a `node` prop that must not reach the DOM.
const omit = (props, ...keys) => Object.fromEntries(Object.entries(props).filter(([k]) => !keys.includes(k)));
const el = (Tag, cls) => (props) => <Tag className={cls} {...omit(props, "node")} />;

const mdComponents = {
  p: el("p", ""),
  h1: el("h1", "pt-1 text-lg font-semibold text-zinc-100"),
  h2: el("h2", "pt-1 text-base font-semibold text-zinc-100"),
  h3: el("h3", "text-sm font-semibold text-zinc-100"),
  ul: el("ul", "list-disc space-y-1 pl-5"),
  ol: el("ol", "list-decimal space-y-1 pl-5"),
  blockquote: el("blockquote", "border-l-2 border-zinc-700 pl-3 text-zinc-400"),
  hr: el("hr", "border-zinc-800"),
  th: el("th", "border border-zinc-700 bg-slate-800 px-3 py-1.5 font-semibold"),
  td: el("td", "border border-zinc-700 px-3 py-1.5"),
  a: (p) => <a target="_blank" rel="noopener noreferrer" className="text-cyan-400 underline underline-offset-2 hover:text-cyan-300" {...omit(p, "node")} />,
  table: (p) => <div className="overflow-x-auto"><table className="w-full border-collapse text-left text-xs" {...omit(p, "node")} /></div>,
  pre: CodeBlock,
  code: (p) => <code className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[0.85em] text-cyan-300" {...omit(p, "node", "className")} />,
};

const Markdown = ({ content }) => (
  <div className="space-y-3 break-words text-sm leading-7 text-zinc-100">
    <ReactMarkdown remarkPlugins={[remarkGfm]} components={mdComponents}>{content}</ReactMarkdown>
  </div>
);

/* ---------- Messages ---------- */

const Attachments = ({ items }) => !items?.length ? null : (
  <ul className="mt-2 flex flex-wrap justify-end gap-2" aria-label="Attached files">
    {items.map((a, i) => {
      const Icon = a.type?.startsWith("image/") ? ImageIcon : Paperclip;
      return (
        <li key={`${a.name}-${i}`} className="flex items-center gap-1.5 rounded-lg bg-slate-800 px-2 py-1 text-xs text-zinc-300">
          <Icon className={`${ico} text-zinc-400`} aria-hidden="true" />
          <span className="max-w-[200px] truncate">{a.name}</span>
        </li>
      );
    })}
  </ul>
);

const UserMessage = ({ content, attachments }) => (
  <div className="flex flex-col items-end">
    <p className="max-w-[85%] whitespace-pre-wrap break-words rounded-2xl rounded-br-md bg-cyan-500/10 px-4 py-2.5 text-sm leading-7 text-zinc-100">
      <span className="sr-only">You: </span>{content}
    </p>
    <Attachments items={attachments} />
  </div>
);

const downloadFile = async (apiBase, f) => {
  const r = await fetch(`${apiBase}${f.url}`, {
    headers: { Authorization: `Bearer ${localStorage.getItem("token")}` },
  });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const url = URL.createObjectURL(await r.blob());
  const a = Object.assign(document.createElement("a"), { href: url, download: f.name });
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

const FileCards = ({ files, apiBase }) => !files?.length ? null : (
  <ul className="mt-3 flex flex-wrap gap-2" aria-label="Generated files">
    {files.map((f) => (
      <li key={f.url}>
        <button
          type="button"
          onClick={() => downloadFile(apiBase, f).catch(() => {})}
          className={`inline-flex items-center gap-2 rounded-xl border border-zinc-700 bg-slate-950 px-3 py-2 text-xs text-zinc-200 transition-colors hover:border-cyan-400 hover:text-cyan-300 ${focusRing}`}>
          <FileText className="h-4 w-4 shrink-0 text-cyan-400" aria-hidden="true" />
          <span className="max-w-[240px] truncate">{f.name}</span>
          <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] uppercase text-zinc-400">{f.format}</span>
          <Download className={`${ico} text-zinc-400`} aria-hidden="true" />
        </button>
      </li>
    ))}
  </ul>
);

const AssistantMessage = ({ content, tokenCount, files, apiBase, showLabel = true }) => (
  <div>
    {showLabel && (
      <p className="mb-1.5 flex items-center gap-2 text-xs font-semibold text-blue-400">
        <span className="h-1.5 w-1.5 rounded-full bg-blue-400" aria-hidden="true" />CB-X
      </p>
    )}
    <Markdown content={content} />
    <FileCards files={files} apiBase={apiBase} />
    {hasTokens(tokenCount) && <span className="mt-2 block font-mono text-[11px] text-zinc-500">{Math.round(tokenCount)} tokens</span>}
  </div>
);

const Thinking = () => (
  <div role="status" className="flex items-center gap-1.5">
    <span className="sr-only">CB-X is thinking</span>
    {[0, 1, 2].map((i) => (
      <span key={i} aria-hidden="true" className="h-1.5 w-1.5 animate-pulse rounded-full bg-blue-400 motion-reduce:animate-none" style={{ animationDelay: `${i * 200}ms` }} />
    ))}
  </div>
);

const Greeting = () => (
  <div className="flex h-full min-h-[200px] flex-col items-center justify-center gap-4 px-4 text-center">
    <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-slate-800 text-blue-400 ring-1 ring-zinc-700">
      <Route className="h-5 w-5" aria-hidden="true" />
    </span>
    <div>
      <h2 className="text-xl font-semibold text-zinc-100">How can I help today?</h2>
      <p className="mx-auto mt-1.5 max-w-md text-sm leading-6 text-zinc-400">
        CB-X reads your request, hands it to the right specialist and returns one combined answer.
      </p>
    </div>
    <ul className="flex flex-wrap justify-center gap-2" aria-label="Specialist workers">
      {WORKERS.map(({ label, Icon }) => (
        <li key={label} className="inline-flex items-center gap-1.5 rounded-full border border-zinc-700 bg-slate-950 px-3 py-1 text-xs text-zinc-300">
          <Icon className="h-3.5 w-3.5 text-blue-400" aria-hidden="true" />{label}
        </li>
      ))}
    </ul>
  </div>
);

/* ---------- OutputBox ---------- */

function OutputBox({
  output, tokenCount, onSend, loading, elapsedMs, conversation, conversationTitle,
  onBackToChats, pendingPrompt, pendingAttachments = [], files = [], apiBase = "",
  chatLimitReached = false, onContinueInNewChat, continuingChat = false, continueError = "",
}) {
  const [copied, copy] = useCopy(output);
  const [previewCoverage, setPreviewCoverage] = useState(40);
  const [previewVisible, setPreviewVisible] = useState(true);
  const scrollRef = useRef(null);
  const stickToBottom = useRef(true);

  // A new prompt always jumps to the bottom.
  useEffect(() => { if (pendingPrompt) stickToBottom.current = true; }, [pendingPrompt]);

  // Follow the stream, unless the person has scrolled up to read.
  useEffect(() => {
    const n = scrollRef.current;
    if (n && stickToBottom.current) n.scrollTop = n.scrollHeight;
  }, [conversation, output, pendingPrompt, loading]);

  const handleScroll = () => {
    const n = scrollRef.current;
    if (n) stickToBottom.current = n.scrollHeight - n.scrollTop - n.clientHeight < 40;
  };

  const wordCount = output ? output.trim().split(/\s+/).length : 0;
  const visibleConversation = conversation?.filter((message) => message.role !== "system");
  const last = visibleConversation?.[visibleConversation.length - 1];
  const showStreamingReply = output && (loading || last?.content !== output);
  const previewAnswer = output || [...(visibleConversation ?? [])].reverse().find((message) => message.role === "assistant")?.content || "";
  const hasPreview = /```html[^\n]*\n[\s\S]*?```/i.test(previewAnswer);
  const reply = (props) => <AssistantMessage apiBase={apiBase} {...props} />;

  const barButton = (active, activeCls) =>
    `inline-flex items-center gap-1.5 rounded-lg border bg-slate-900 px-2.5 py-1 text-xs transition-colors hover:bg-slate-950 disabled:cursor-not-allowed disabled:opacity-60 ${focusRing} ${
      active ? activeCls : "border-zinc-700 text-zinc-300 hover:border-blue-500 hover:text-zinc-200"
    }`;

  return (
    <div className="flex min-h-0 max-h-[900px] w-full min-w-0 flex-1 flex-col self-stretch overflow-hidden rounded-[20px] border border-zinc-800 bg-slate-900">
    {(conversation || output) && (
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-zinc-800 px-4 py-2">
          {conversation ? (
            <div className="flex min-w-0 items-center gap-3">
              <button onClick={onBackToChats} disabled={continuingChat} className={`inline-flex shrink-0 items-center gap-1 rounded text-xs text-cyan-300 transition-colors hover:text-cyan-200 disabled:opacity-50 ${focusRing}`}>
                <ArrowLeft className={ico} aria-hidden="true" />Back
              </button>
              <span className="truncate text-sm font-medium text-zinc-200">{conversationTitle || "Chat"}</span>
            </div>
          ) : <div />}

          {(output || hasPreview) && (
            <div className="flex shrink-0 items-center gap-2">
              {hasPreview && (
                <button
                  type="button"
                  onClick={() => setPreviewVisible((visible) => !visible)}
                  aria-pressed={previewVisible}
                  className={barButton(false)}
                >
                  {previewVisible
                    ? <EyeOff className={ico} aria-hidden="true" />
                    : <Eye className={ico} aria-hidden="true" />}
                  {previewVisible ? "Hide preview" : "Show preview"}
                </button>
              )}
              {output && (
                <>
                  <button onClick={copy} className={barButton(copied, "border-green-400 text-green-400")}>
                    <CopyIcon copied={copied} />{copied ? "Copied" : "Copy"}
                  </button>
                  <button onClick={onSend} disabled={loading || continuingChat} className={barButton(loading || continuingChat, "border-green-400 text-green-400")}>
                    {loading
                      ? <Loader2 className={`${ico} animate-spin motion-reduce:animate-none`} aria-hidden="true" />
                      : <RotateCw className={ico} aria-hidden="true" />}
                    {loading ? "Thinking…" : "Rethink"}
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      )}

      {chatLimitReached && (
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-zinc-800 bg-slate-950/60 px-4 py-3">
          <div>
            <p className="text-sm font-medium text-zinc-200">This chat has reached its 30-exchange limit.</p>
            <p className="mt-0.5 text-xs text-zinc-400">Continue in a new chat with a summary and the recent messages.</p>
            {continueError && <p role="alert" className="mt-1 text-xs text-red-400">{continueError}</p>}
          </div>
          <button
            type="button"
            onClick={onContinueInNewChat}
            disabled={continuingChat}
            className={`inline-flex shrink-0 items-center gap-2 rounded-lg bg-slate-600 px-3 py-2 text-xs font-medium text-white transition-colors hover:bg-slate-500 disabled:cursor-wait disabled:opacity-60 ${focusRing}`}
          >
            {continuingChat
              ? <><Loader2 className={`${ico} animate-spin`} aria-hidden="true" />Summarizing…</>
              : <>Continue in new chat<ArrowRight className={ico} aria-hidden="true" /></>}
          </button>
        </div>
      )}

      <div className={`flex min-h-0 flex-1 ${hasPreview && previewVisible ? "flex-col md:flex-row" : "flex-col"}`}>
        <div
          ref={scrollRef}
          onScroll={handleScroll}
          aria-busy={loading}
          className="min-h-0 min-w-0 overflow-y-auto p-4 scrollbar-thin scrollbar-thumb-zinc-700"
          style={hasPreview && previewVisible ? { flex: `0 0 ${100 - previewCoverage}%` } : { flex: "1 1 0%" }}
        >
          {conversation ? (
            <div className="mx-auto flex max-w-5xl flex-col gap-5">
              {visibleConversation.length === 0 && !pendingPrompt && (
                <p className="py-10 text-center text-sm text-zinc-500">This chat is empty. Ask something below.</p>
              )}
              {visibleConversation.map((m, i) => m.role === "user"
                ? <UserMessage key={`${m.role}-${i}`} content={m.content} attachments={m.attachments} />
                : <div key={`${m.role}-${i}`}>{reply({ content: m.content, tokenCount: m.token_count, files: m.files })}</div>)}
              {pendingPrompt && <UserMessage content={pendingPrompt} attachments={pendingAttachments} />}
              {loading && !output && <Thinking />}
              {showStreamingReply && reply({ content: output, files })}
            </div>
          ) : (
            <div className="mx-auto h-full max-w-5xl">
              {output ? reply({ content: output, files, showLabel: false })
                : loading ? <Thinking />
                : <Greeting />}
            </div>
          )}
        </div>
        {hasPreview && previewVisible && (
          <aside
            aria-label="HTML preview"
            className="flex min-h-0 min-w-0 flex-col border-t border-zinc-800 md:border-l md:border-t-0"
            style={{ flex: `0 0 ${previewCoverage}%` }}
          >
            <div className="flex shrink-0 items-center gap-3 border-b border-zinc-800 px-3 py-2">
              <span className="shrink-0 text-xs font-medium text-zinc-300">Preview</span>
              <input
                type="range"
                min="25"
                max="60"
                step="1"
                value={previewCoverage}
                onChange={(event) => setPreviewCoverage(Number(event.target.value))}
                aria-label="Preview pane size"
                aria-valuetext={`${previewCoverage}% of the available space`}
                className="h-1 w-full cursor-ew-resize accent-cyan-400"
              />
              <span className="shrink-0 font-mono text-[10px] text-zinc-500">{previewCoverage}%</span>
            </div>
            <Preview answer={previewAnswer} className="min-h-0 flex-1" />
          </aside>
        )}
      </div>

      {(output || loading) && (
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-x-6 gap-y-1 border-t border-zinc-800 px-4 py-2 font-mono text-[11px] text-zinc-500">
          <span>{wordCount} words</span>
          <span className="flex items-center gap-6">
            <span>{output?.length ?? 0} chars</span>
            <span>{hasTokens(tokenCount) ? Math.round(tokenCount) : 0} tokens</span>
            <span>{(elapsedMs / 1000).toFixed(1)}s</span>
          </span>
        </div>
      )}
    </div>
  );
}

export default OutputBox;