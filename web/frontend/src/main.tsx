import "@xterm/xterm/css/xterm.css";

import { cancelDetailHistory, dialogHandledBack, pushDetailHistory, useDialogHistory } from './dialog-history';
import { ModalBackdrop, useDialogDismiss } from './dialog-dismiss';
import { SessionPushToggle } from './SessionPushToggle';
import { CodexChat } from "./CodexChat";
import { orbitWebSocket } from "./orbit-websocket";
import { fetchWorkspaceImage } from "./workspace-images";
import { copyText } from "./clipboard";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { Check, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Copy, Eye, FilePlus, FileText, FolderOpen, FolderPlus, Home, Image as ImageIcon, Info, LogOut, Menu, MessageSquare, MoreHorizontal, Moon, PanelLeftClose, PanelLeftOpen, Pencil, Plus, PlugZap, RefreshCcw, Save, Server, Star, Sun, Terminal as TerminalIcon, Trash2, X } from "lucide-react";
import { Terminal as XTermTerminal } from "@xterm/xterm";
import { FitAddon } from "@xterm/addon-fit";
import { WebLinksAddon } from "@xterm/addon-web-links";
import { FileMarkdownPreview } from "./FileMarkdownPreview";
import { basicSetup, EditorView } from "codemirror";
import { search } from "@codemirror/search";
import { HighlightStyle, syntaxHighlighting, StreamLanguage } from "@codemirror/language";
import { tags } from "@lezer/highlight";
import { javascript } from "@codemirror/lang-javascript";
import { python } from "@codemirror/lang-python";
import { rust } from "@codemirror/lang-rust";
import { go } from "@codemirror/lang-go";
import { java } from "@codemirror/lang-java";
import { cpp } from "@codemirror/lang-cpp";
import { css as langCss } from "@codemirror/lang-css";
import { html as langHtml } from "@codemirror/lang-html";
import { json as langJson } from "@codemirror/lang-json";
import { markdown as langMarkdown } from "@codemirror/lang-markdown";
import { sql as langSql } from "@codemirror/lang-sql";
import { xml as langXml } from "@codemirror/lang-xml";
import { sass as langSass } from "@codemirror/lang-sass";
import { yaml } from "@codemirror/legacy-modes/mode/yaml";
import { shell } from "@codemirror/legacy-modes/mode/shell";
import { ruby } from "@codemirror/legacy-modes/mode/ruby";
import { lua } from "@codemirror/legacy-modes/mode/lua";
import { r as rMode } from "@codemirror/legacy-modes/mode/r";
import { toml } from "@codemirror/legacy-modes/mode/toml";
import { swift } from "@codemirror/legacy-modes/mode/swift";
import { dockerFile } from "@codemirror/legacy-modes/mode/dockerfile";
import { csharp, kotlin } from "@codemirror/legacy-modes/mode/clike";
import "xterm/css/xterm.css";
import "./styles/app.css";

function registerServiceWorker() {
  if (!("serviceWorker" in navigator)) return;
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/service-worker.js", { updateViaCache: "none" }).catch((err) => {
      console.warn("service worker registration failed", err);
    });
  });
}

const IMAGE_EXTS = new Set(["jpg", "jpeg", "png", "gif", "svg", "webp", "bmp", "ico", "avif", "tiff", "tif"]);
const MARKDOWN_EXTS = new Set(["md", "mdx", "markdown"]);

function fileExt(path: string): string {
  return path.split(".").pop()?.toLowerCase() ?? "";
}

type FileViewKind = "image" | "markdown" | "code";

function getFileViewKind(path: string): FileViewKind {
  const ext = fileExt(path);
  if (IMAGE_EXTS.has(ext)) return "image";
  if (MARKDOWN_EXTS.has(ext)) return "markdown";
  return "code";
}

function FileImage({ path, connection, name }: { path: string; connection: OrbitConnection; name: string }) {
  const [source, setSource] = useState("");
  const [failed, setFailed] = useState(false);
  const {url, token} = connection;
  useEffect(() => {
    const controller = new AbortController();
    let objectUrl = "";
    setSource("");
    setFailed(false);
    void fetchWorkspaceImage(path, url, token, controller.signal).then(blob => {
      if (controller.signal.aborted) return;
      objectUrl = URL.createObjectURL(blob);
      setSource(objectUrl);
    }).catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => { controller.abort(); if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [path, url, token]);
  return source ? <img src={source} alt={name} /> : <span role="status">{failed ? "Image preview unavailable" : "Loading image…"}</span>;
}

const EXT_LANG: Record<string, string> = {
  ts: "typescript", tsx: "typescript",
  js: "javascript", jsx: "javascript",
  mjs: "javascript", cjs: "javascript",
  py: "python",
  rs: "rust",
  go: "go",
  rb: "ruby",
  java: "java",
  c: "c", h: "c",
  cpp: "cpp", cc: "cpp", cxx: "cpp", hpp: "cpp",
  cs: "csharp",
  php: "php",
  swift: "swift",
  kt: "kotlin", kts: "kotlin",
  sh: "bash", zsh: "bash", bash: "bash",
  yaml: "yaml", yml: "yaml",
  json: "json",
  toml: "toml",
  html: "xml", htm: "xml",
  xml: "xml",
  css: "css",
  scss: "scss",
  sql: "sql",
  md: "markdown",
  dockerfile: "dockerfile",
  lua: "lua",
  r: "r",
};

function getLang(path: string): string | undefined {
  const name = path.split(/[\\/]/).pop()?.toLowerCase() ?? "";
  if (name === "dockerfile") return "dockerfile";
  return EXT_LANG[fileExt(path)];
}


function getCmLanguage(path: string) {
  const lang = getLang(path);
  switch (lang) {
    case "typescript": return javascript({ typescript: true, jsx: path.endsWith(".tsx") });
    case "javascript": return javascript({ jsx: path.endsWith(".jsx") });
    case "python":     return python();
    case "rust":       return rust();
    case "go":         return go();
    case "java":       return java();
    case "c":
    case "cpp":        return cpp();
    case "css":        return langCss();
    case "scss":       return langSass({ indented: false });
    case "html":       return langHtml();
    case "xml":        return langXml();
    case "json":       return langJson();
    case "sql":        return langSql();
    case "markdown":   return langMarkdown();
    case "yaml":       return StreamLanguage.define(yaml);
    case "bash":       return StreamLanguage.define(shell);
    case "ruby":       return StreamLanguage.define(ruby);
    case "lua":        return StreamLanguage.define(lua);
    case "r":          return StreamLanguage.define(rMode);
    case "toml":       return StreamLanguage.define(toml);
    case "swift":      return StreamLanguage.define(swift);
    case "kotlin":     return StreamLanguage.define(kotlin);
    case "csharp":     return StreamLanguage.define(csharp);
    case "dockerfile": return StreamLanguage.define(dockerFile);
    default:           return [];
  }
}

const cmTheme = EditorView.theme({
  "&": { height: "100%", backgroundColor: "var(--orbit-surface)", color: "var(--orbit-ink)", fontSize: "13px" },
  ".cm-scroller": {
    fontFamily: "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace",
    lineHeight: "1.5",
    overflow: "auto",
  },
  ".cm-content": { caretColor: "var(--orbit-ink)", padding: "0" },
  ".cm-cursor, .cm-dropCursor": { borderLeftColor: "var(--orbit-ink)" },
  "&.cm-focused": { outline: "none" },
  "&.cm-focused .cm-selectionBackground, .cm-selectionBackground": { backgroundColor: "var(--orbit-accent-highlight)" },
  ".cm-gutters": {
    backgroundColor: "var(--orbit-subtle)",
    color: "var(--orbit-secondary)",
    border: "none",
    borderRight: "1px solid var(--orbit-border-subtle)",
    userSelect: "none",
  },
  ".cm-lineNumbers .cm-gutterElement": { padding: "0 10px 0 6px", minWidth: "36px", textAlign: "right" },
  ".cm-activeLine": { backgroundColor: "var(--orbit-accent-soft)" },
  ".cm-activeLineGutter": { backgroundColor: "var(--orbit-accent-soft)", color: "var(--orbit-accent)" },
  ".cm-foldPlaceholder": { backgroundColor: "var(--orbit-border-subtle)", border: "1px solid var(--orbit-control-border)", color: "var(--orbit-secondary)", borderRadius: "3px", padding: "0 4px", margin: "0 2px" },
  ".cm-panels": { backgroundColor: "var(--orbit-subtle)", zIndex: "10" },
  ".cm-panels.cm-panels-top": { borderBottom: "1px solid var(--orbit-border)" },
  ".cm-panels.cm-panels-bottom": { borderTop: "1px solid var(--orbit-border)" },
  ".cm-search": { display: "flex", gap: "6px", alignItems: "center", padding: "5px 10px", flexWrap: "wrap" },
  ".cm-search input[type=text]": {
    height: "24px", padding: "0 6px",
    border: "1px solid var(--orbit-control-border)", borderRadius: "3px",
    outline: "none",
    fontFamily: "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace",
    fontSize: "12px", minWidth: "150px",
  },
  ".cm-search input[type=text]:focus": { borderColor: "var(--orbit-accent)", boxShadow: "0 0 0 2px var(--orbit-accent-highlight)" },
  ".cm-search input[type=checkbox]": { margin: "0", width: "14px", height: "14px", cursor: "pointer" },
  ".cm-search button": {
    height: "24px", padding: "0 8px",
    border: "1px solid var(--orbit-control-border)", borderRadius: "3px",
    cursor: "pointer", backgroundColor: "var(--orbit-surface)",
    fontSize: "12px", fontFamily: "system-ui, sans-serif", whiteSpace: "nowrap",
  },
  ".cm-search button:hover": { backgroundColor: "var(--orbit-accent-soft)", borderColor: "var(--orbit-selection-border)" },
  ".cm-search button[name=close]": { border: "none", background: "none", padding: "0 4px", fontSize: "16px", color: "var(--orbit-secondary)" },
  ".cm-search label": { display: "inline-flex", alignItems: "center", gap: "3px", fontSize: "12px", color: "var(--orbit-secondary)", cursor: "pointer", userSelect: "none" },
  ".cm-searchMatch": { backgroundColor: "var(--code-match)", outline: "1px solid var(--orbit-warning-mark)", borderRadius: "2px" },
  ".cm-searchMatch.cm-searchMatch-selected": { backgroundColor: "var(--code-match-selected)", outline: "1px solid var(--orbit-warning-mark)" },
  ".cm-tooltip": { border: "1px solid var(--orbit-control-border)", borderRadius: "4px", backgroundColor: "var(--orbit-surface)", boxShadow: "0 4px 12px var(--orbit-shadow)" },
  ".cm-tooltip-autocomplete ul li[aria-selected]": { backgroundColor: "var(--orbit-accent-soft)", color: "inherit" },
}, { dark: false });

const cmHighlight = HighlightStyle.define([
  { tag: tags.keyword,                   color: "var(--code-keyword)" },
  { tag: tags.controlKeyword,            color: "var(--code-control)" },
  { tag: tags.operatorKeyword,           color: "var(--code-keyword)" },
  { tag: tags.definitionKeyword,         color: "var(--code-keyword)" },
  { tag: tags.moduleKeyword,             color: "var(--code-keyword)" },
  { tag: tags.comment,                   color: "var(--code-comment)" },
  { tag: tags.lineComment,               color: "var(--code-comment)" },
  { tag: tags.blockComment,              color: "var(--code-comment)" },
  { tag: tags.docComment,                color: "var(--code-comment)" },
  { tag: tags.string,                    color: "var(--code-string)" },
  { tag: tags.special(tags.string),      color: "var(--code-special)" },
  { tag: tags.regexp,                    color: "var(--code-regexp)" },
  { tag: tags.number,                    color: "var(--code-number)" },
  { tag: tags.bool,                      color: "var(--code-keyword)" },
  { tag: tags.null,                      color: "var(--code-keyword)" },
  { tag: tags.typeName,                  color: "var(--code-type)" },
  { tag: tags.className,                 color: "var(--code-type)" },
  { tag: tags.typeOperator,              color: "var(--code-keyword)" },
  { tag: tags.function(tags.variableName), color: "var(--code-function)" },
  { tag: tags.function(tags.propertyName), color: "var(--code-function)" },
  { tag: tags.definition(tags.variableName), color: "var(--code-name)" },
  { tag: tags.definition(tags.propertyName), color: "var(--code-name)" },
  { tag: tags.propertyName,              color: "var(--code-name)" },
  { tag: tags.variableName,              color: "var(--code-name)" },
  { tag: tags.namespace,                 color: "var(--code-type)" },
  { tag: tags.operator,                  color: "var(--orbit-ink)" },
  { tag: tags.punctuation,               color: "var(--orbit-ink)" },
  { tag: tags.bracket,                   color: "var(--orbit-ink)" },
  { tag: tags.tagName,                   color: "var(--code-markup)" },
  { tag: tags.attributeName,             color: "var(--code-attribute)" },
  { tag: tags.attributeValue,            color: "var(--code-keyword)" },
  { tag: tags.meta,                      color: "var(--orbit-secondary)" },
  { tag: tags.heading,                   color: "var(--code-markup)", fontWeight: "bold" },
  { tag: tags.strong,                    fontWeight: "bold" },
  { tag: tags.emphasis,                  fontStyle: "italic" },
  { tag: tags.link,                      color: "var(--orbit-accent)", textDecoration: "underline" },
  { tag: tags.strikethrough,             textDecoration: "line-through" },
  { tag: tags.inserted,                  color: "var(--code-inserted)" },
  { tag: tags.deleted,                   color: "var(--orbit-danger)" },
  { tag: tags.invalid,                   textDecoration: "underline wavy var(--orbit-danger)" },
]);

export type Session = {
  mode?: "cli" | "web";
  codex_thread_id?: string | null;
  id: string;
  name: string;
  tool: string;
  status: string;
  pid?: number;
  cwd: string;
  created_at?: string;
  last_attached_at?: string | null;
  exit_code?: number | null;
};

type AgentBackend = { id: string; name: string; command: string; args: string[]; modes?: ("cli" | "web")[] };
type OrbitConnection = { id: string; label: string; url: string; token: string };
type ConnectedSession = Session & { connection: OrbitConnection; key: string };
type LogLine = { id: number; timestamp: string; content: string };
type LogsResponse = {
  lines: LogLine[];
  next_after: number | null;
  snapshot_last_id: number | null;
  has_more: boolean;
};
type DirListing = {
  cwd: string;
  home: string;
  path: string;
  parent: string | null;
  dirs: Array<{ name: string; path: string }>;
};

type FsEntry = { name: string; path: string; kind: "dir" | "file" };
type ListEntriesResponse = {
  path: string;
  parent: string | null;
  home: string;
  entries: FsEntry[];
  can_create_file?: boolean;
  can_move_file?: boolean;
};
type OpenedFile = { path: string; content: string; savedContent: string };
type EntryTree = Record<string, FsEntry[]>;
type TerminalModifier = "shift" | "ctrl" | "cmd" | "alt";

const DEFAULT_MASTER_PANE_WIDTH = 320;
const MIN_MASTER_PANE_WIDTH = 280;
const MAX_MASTER_PANE_WIDTH = 860;
const SESSION_COLLAPSE_EDGE = 24;
const MASTER_PANE_WIDTH_KEY = "orbit.masterPaneWidth";
const CONNECTION_FAILED_MESSAGE_SUFFIX = " orbitd connection failed";

const defaultBackends: AgentBackend[] = [
  { id: "codex", name: "Codex", command: "codex", args: [] },
  { id: "claude", name: "Claude Code", command: "claude", args: [] },
  { id: "opencode", name: "OpenCode", command: "opencode", args: [] },
  { id: "pi", name: "pi", command: "pi", args: [] }
];

function normalizeOrbitdUrl(value: string) {
  return value.trim().replace(/\/+$/, "");
}

function makeId() {
  return crypto.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

function connectionKey(connectionId: string, sessionId: string) {
  return `${connectionId}:${sessionId}`;
}

function savedConnections() {
  const raw = localStorage.getItem("orbit.connections");
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as OrbitConnection[];
      return parsed.filter((item) => item.id && item.url && typeof item.token === "string");
    } catch {
      return [];
    }
  }
  const token = localStorage.getItem("orbit.token") || "";
  if (!token) return [];
  return [{
    id: makeId(),
    label: "Default",
    url: "http://127.0.0.1:7777",
    token
  }];
}

function persistConnections(connections: OrbitConnection[]) {
  localStorage.setItem("orbit.connections", JSON.stringify(connections));
  localStorage.removeItem("orbit.token");
}

async function api(path: string, init: RequestInit = {}, connection?: OrbitConnection) {
  if (!connection) throw new Error("No orbitd connection selected");
  const headers = {
    Authorization: `Bearer ${connection.token}`,
    "x-orbitd-url": connection.url,
    ...(init.body ? { "content-type": "application/json" } : {}),
    ...(init.headers || {})
  };
  const res = await fetch(path, { ...init, headers });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(text || `${res.status} ${res.statusText}`);
  }
  if (res.status === 204) return null;
  return res.json();
}

function fileOperationError(err: unknown) {
  const message = err instanceof Error ? err.message : String(err);
  try {
    const response: unknown = JSON.parse(message);
    if (response && typeof response === "object" && "error" in response && typeof response.error === "string") {
      return response.error;
    }
  } catch {}
  return message;
}

async function createDirectory(connection: OrbitConnection, parent: string, name: string) {
  return api("/api/v1/fs/dirs", {
    method: "POST",
    body: JSON.stringify({ parent, name }),
  }, connection) as Promise<{ path: string }>;
}

function parseEnv(input: string) {
  const env: Record<string, string> = {
    TERM: "xterm-256color",
    COLORTERM: "truecolor",
    COLORFGBG: "15;0"
  };
  for (const part of input.trim().split(/\s+/)) {
    if (!part) continue;
    const idx = part.indexOf("=");
    if (idx > 0) env[part.slice(0, idx)] = part.slice(idx + 1);
  }
  return env;
}

function encodeBytes(text: string) {
  const bytes = new TextEncoder().encode(text);
  let binary = "";
  bytes.forEach((byte) => binary += String.fromCharCode(byte));
  return btoa(binary);
}

function decodeBytes(data: string) {
  const binary = atob(data);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder('utf-8').decode(bytes);
}

function stripAnsiControlCodes(text: string): string {
  // CSI 시퀀스 중 커서 이동/화면 제어 관련 제거 (색상 코드는 ansi_up 가 처리)
  return text.replace(/\x1b\[(\??)(\d*)([a-zA-Z])/g, (match, prefix, code, cmd) => {
    // 색상/스타일 코드는 유지 (m 명령)
    if (cmd === 'm') return match;
    // 그 외 제어 코드는 제거
    return '';
  }).replace(/\x1b\][^\x07]*\x07/g, '') // OSC 시퀀스 제거
    .replace(/\x1b[\x1b\\]/g, ''); // ESC character 제거
}

async function websocketText(data: MessageEvent["data"]) {
  if (typeof data === "string") return data;
  if (data instanceof Blob) return data.text();
  if (data instanceof ArrayBuffer) return new TextDecoder().decode(data);
  return String(data);
}

function isDetachInput(data: string) {
  return data === "\x1d"
    || data === "\x1c"
    || data === "\x1b[93;5u"
    || data === "\x1b[92;5u"
    || data === "\x1b[27;5;93~"
    || data === "\x1b[27;5;92~";
}

function findScrollableParent(target: EventTarget | null) {
  let node = target instanceof Element ? target : null;
  while (node && node !== document.documentElement) {
    const style = window.getComputedStyle(node);
    const canScroll = /(auto|scroll)/.test(style.overflowY) && node.scrollHeight > node.clientHeight;
    if (canScroll) return node;
    node = node.parentElement;
  }
  return null;
}

function isCoarsePointer() {
  return window.matchMedia?.("(pointer: coarse)").matches ?? false;
}

// Bridges touch drags into xterm.js's mouse-based SelectionService (long-press
// to start, since xterm has no native touch selection) so users can drag to
// select terminal text on mobile the same way mouse-drag selection works on desktop.
function createTouchSelectionController(term: XTermTerminal, onSelectionChange: (hasSelection: boolean) => void) {
  const LONG_PRESS_MS = 350;
  const MOVE_TOLERANCE = 10;
  let longPressTimer: number | undefined;
  let selecting = false;
  let startX = 0;
  let startY = 0;

  const clearTimer = () => {
    if (longPressTimer !== undefined) {
      window.clearTimeout(longPressTimer);
      longPressTimer = undefined;
    }
  };

  const dispatchMouse = (type: string, touch: Touch) => {
    term.element?.dispatchEvent(new MouseEvent(type, {
      bubbles: true,
      cancelable: true,
      clientX: touch.clientX,
      clientY: touch.clientY,
      button: 0,
      detail: 1
    }));
  };

  return {
    isSelecting: () => selecting,
    handleTouchStart(touch: Touch) {
      startX = touch.clientX;
      startY = touch.clientY;
      clearTimer();
      longPressTimer = window.setTimeout(() => {
        longPressTimer = undefined;
        selecting = true;
        navigator.vibrate?.(10);
        dispatchMouse("mousedown", touch);
        onSelectionChange(term.hasSelection());
      }, LONG_PRESS_MS);
    },
    // Returns true when the move was consumed for selection, so callers should
    // preventDefault() and skip their own scroll/gesture handling for this move.
    handleTouchMove(touch: Touch): boolean {
      if (selecting) {
        dispatchMouse("mousemove", touch);
        onSelectionChange(term.hasSelection());
        return true;
      }
      const dx = Math.abs(touch.clientX - startX);
      const dy = Math.abs(touch.clientY - startY);
      if (dx > MOVE_TOLERANCE || dy > MOVE_TOLERANCE) clearTimer();
      return false;
    },
    handleTouchEnd(touch: Touch | undefined) {
      clearTimer();
      if (selecting) {
        selecting = false;
        if (touch) dispatchMouse("mouseup", touch);
        onSelectionChange(term.hasSelection());
      }
    },
    dispose() {
      clearTimer();
    }
  };
}

function SelectionCopyButton({ className, onCopy }: { className: string; onCopy: () => string }) {
  const [status, setStatus] = useState<"idle" | "copied" | "failed">("idle");
  return <button
    type="button"
    className={className}
    onClick={async () => {
      const text = onCopy();
      if (!text) return;
      const ok = await copyText(text);
      setStatus(ok ? "copied" : "failed");
      window.setTimeout(() => setStatus("idle"), 1200);
    }}
  >
    <Copy size={14} />{status === "copied" ? "Copied" : status === "failed" ? "Failed" : "Copy"}
  </button>;
}

function maxMasterPaneWidth() {
  return window.innerWidth <= 820 ? MAX_MASTER_PANE_WIDTH : Math.min(MAX_MASTER_PANE_WIDTH, window.innerWidth - 430);
}

function clampMasterPaneWidth(value: number) {
  return Math.round(Math.max(MIN_MASTER_PANE_WIDTH, Math.min(value, maxMasterPaneWidth())));
}

function savedMasterPaneWidth() {
  const saved = localStorage.getItem(MASTER_PANE_WIDTH_KEY);
  const value = saved ? Number(saved) : DEFAULT_MASTER_PANE_WIDTH;
  return clampMasterPaneWidth(Number.isFinite(value) ? value : DEFAULT_MASTER_PANE_WIDTH);
}

function useMobileViewportGuards() {
  useEffect(() => {
    let startX = 0;
    let startY = 0;

    const updateViewport = () => {
      const viewport = window.visualViewport;
      const height = viewport?.height ?? window.innerHeight;
      const keyboardInset = Math.max(0, window.innerHeight - height - (viewport?.offsetTop ?? 0));
      document.documentElement.style.setProperty("--visual-viewport-height", `${height}px`);
      document.documentElement.style.setProperty("--visual-viewport-top", `${viewport?.offsetTop ?? 0}px`);
      document.documentElement.style.setProperty("--keyboard-inset", `${keyboardInset}px`);
      document.documentElement.dataset.keyboardOpen = String(keyboardInset > 120);
    };

    const onTouchStart = (event: TouchEvent) => {
      startX = event.touches[0]?.clientX ?? 0;
      startY = event.touches[0]?.clientY ?? 0;
    };

    const onTouchMove = (event: TouchEvent) => {
      if (event.target instanceof Element && event.target.closest(".xtermHost")) return;

      const touch = event.touches[0];
      if (!touch) return;

      const deltaX = touch.clientX - startX;
      const deltaY = touch.clientY - startY;
      if (Math.abs(deltaY) <= Math.abs(deltaX)) return;

      const scrollable = findScrollableParent(event.target);
      if (!scrollable) {
        event.preventDefault();
        return;
      }

      const atTop = scrollable.scrollTop <= 0;
      const atBottom = scrollable.scrollTop + scrollable.clientHeight >= scrollable.scrollHeight - 1;
      if ((atTop && deltaY > 0) || (atBottom && deltaY < 0)) event.preventDefault();
    };

    updateViewport();
    window.visualViewport?.addEventListener("resize", updateViewport);
    window.visualViewport?.addEventListener("scroll", updateViewport);
    window.addEventListener("resize", updateViewport);
    document.addEventListener("touchstart", onTouchStart, { passive: true });
    document.addEventListener("touchmove", onTouchMove, { passive: false });

    return () => {
      window.visualViewport?.removeEventListener("resize", updateViewport);
      window.visualViewport?.removeEventListener("scroll", updateViewport);
      window.removeEventListener("resize", updateViewport);
      document.removeEventListener("touchstart", onTouchStart);
      document.removeEventListener("touchmove", onTouchMove);
      document.documentElement.style.removeProperty("--visual-viewport-height");
      document.documentElement.style.removeProperty("--visual-viewport-top");
      document.documentElement.style.removeProperty("--keyboard-inset");
      delete document.documentElement.dataset.keyboardOpen;
    };
  }, []);
}

function App() {
  useMobileViewportGuards();

  const [darkTheme, setDarkTheme] = useState(() => document.documentElement.dataset.theme === "dark");
  const [connections, setConnections] = useState<OrbitConnection[]>(() => savedConnections());
  const [masterPaneWidth, setMasterPaneWidth] = useState(savedMasterPaneWidth);
  const [sessionsCollapsed, setSessionsCollapsed] = useState(false);
  const sessionListToggleRef = useRef<HTMLButtonElement>(null);
  const focusSessionListToggle = useRef(false);
  React.useLayoutEffect(() => {
    if (focusSessionListToggle.current) sessionListToggleRef.current?.focus({ preventScroll: true });
    focusSessionListToggle.current = false;
  }, [sessionsCollapsed]);
  const [pushTarget, setPushTarget] = useState(() => {
    const query = new URLSearchParams(location.search);
    const session = query.get("orbitSession");
    const connection = query.get("orbitConnection");
    return session && connection && connections.some(item => item.id === connection) ? { session, connection } : null;
  });
  const [activeConnectionId, setActiveConnectionId] = useState(() => pushTarget?.connection || localStorage.getItem("orbit.activeConnection") || "");
  const [sessions, setSessions] = useState<ConnectedSession[]>([]);
  const [backendCatalog, setBackendCatalog] = useState<Record<string, AgentBackend[]>>({});
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [deletingSessionKey, setDeletingSessionKey] = useState<string | null>(null);
  const [sessionActions, setSessionActions] = useState<{ key: string; trigger: HTMLButtonElement; mobile: boolean } | null>(null);
  const closeSessionActions = React.useCallback(() => setSessionActions(null), []);
  const showAll = true;
  const [tool, setTool] = useState("codex");
  const [sessionModeOverride, setSessionMode] = useState<"cli" | "web" | null>(null);
  const [cwd, setCwd] = useState("");
  const [env, setEnv] = useState("");
  const [busy, setBusy] = useState(false);
  const [messageState, setMessageState] = useState<{ text: string; epoch: number }>({ text: "", epoch: 0 });
  const setMessage = React.useCallback((text: string) => {
    setMessageState((prev) => ({ text, epoch: prev.epoch + 1 }));
  }, []);
  const message = messageState.text;
  const [folderOpen, setFolderOpen] = useState(false);
  const [dirListing, setDirListing] = useState<DirListing | null>(null);
  const [dirBusy, setDirBusy] = useState(false);
  const [dirError, setDirError] = useState("");
  const dirRequest = useRef(0);
  const [fileEditorOpen, setFileEditorOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [detailOpen, setDetailOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [runError, setRunError] = useState("");
  const [connectionOpen, setConnectionOpen] = useState(false);
  const [editingConnection, setEditingConnection] = useState<OrbitConnection | null>(null);

  const authed = connections.length > 0;
  const detailOpenRef = useRef(detailOpen);
  const mobileDetailHistoryRef = useRef(false);
  const activeConnection = useMemo(() => {
    return connections.find((connection) => connection.id === activeConnectionId) ?? connections[0] ?? null;
  }, [connections, activeConnectionId]);
  const backends = backendCatalog[activeConnection?.id || ""] || defaultBackends;
  const supportsCodexWeb = tool === "codex" && backends.some(backend => backend.id === "codex" && backend.modes?.includes("web"));
  const sessionMode = supportsCodexWeb ? sessionModeOverride ?? "web" : "cli";
  const selected = useMemo(() => sessions.find((session) => session.key === selectedKey) ?? null, [sessions, selectedKey]);
  const layoutStyle = { "--master-pane-width": `${masterPaneWidth}px` } as React.CSSProperties;

  function closeDetail() {
    if (mobileDetailHistoryRef.current && history.state?.orbitDetail && !history.state?.orbitModal) {
      history.back();
    } else {
      setDetailOpen(false);
    }
  }

  function saveConnectionList(next: OrbitConnection[]) {
    setConnections(next);
    persistConnections(next);
    const nextActive = next.find((connection) => connection.id === activeConnectionId)?.id ?? next[0]?.id ?? "";
    setActiveConnectionId(nextActive);
    if (nextActive) localStorage.setItem("orbit.activeConnection", nextActive);
    else localStorage.removeItem("orbit.activeConnection");
  }

  async function addConnection(input: { label: string; url: string; token: string }) {
    const connection: OrbitConnection = {
      id: editingConnection?.id ?? makeId(),
      label: input.label.trim() || normalizeOrbitdUrl(input.url),
      url: normalizeOrbitdUrl(input.url),
      token: input.token.trim()
    };
    await api("/api/v1/auth/check", {}, connection);
    const next = editingConnection ? connections.map(item => item.id === connection.id ? connection : item) : [...connections, connection];
    if (editingConnection) { setSelectedKey(null); setDetailOpen(false); }
    setConnections(next);
    persistConnections(next);
    setActiveConnectionId(connection.id);
    localStorage.setItem("orbit.activeConnection", connection.id);
  }

  function removeConnection(id: string) {
    const next = connections.filter((connection) => connection.id !== id);
    saveConnectionList(next);
    setSessions((current) => current.filter((session) => session.connection.id !== id));
    if (selected?.connection.id === id) setSelectedKey(null);
    if (next.length === 0) setSettingsOpen(false);
  }

  function selectActiveConnection(id: string) {
    setActiveConnectionId(id);
    if (id) localStorage.setItem("orbit.activeConnection", id);
  }

  async function loadBackends() {
    if (!activeConnection) return;
    try {
      const items = await api("/api/v1/backends", {}, activeConnection) as AgentBackend[];
      if (items.length > 0) setBackendCatalog(current => ({ ...current, [activeConnection.id]: items }));
    } catch (err) {
      setMessage(err instanceof Error ? err.message : String(err));
    }
  }

  async function load() {
    if (connections.length === 0 || !activeConnection) return [] as ConnectedSession[];
    try {
      const query = showAll ? "" : "?status=running";
      const items = await api(`/api/v1/sessions${query}`, {}, activeConnection) as Session[];
      const nextSessions = items.map((session) => ({
        ...session,
        connection: activeConnection,
        key: connectionKey(activeConnection.id, session.id)
      }));
      setSessions(nextSessions);
      return nextSessions;
    } catch (err) {
      setMessage(err instanceof Error ? err.message : String(err));
      return [] as ConnectedSession[];
    }
  }

  async function runSession(inTempFolder = false) {
    if (!activeConnection || busy) return;
    setRunError("");
    setBusy(true);
    let tempCwd: string | undefined;
    try {
      const body: Record<string, unknown> = { tool, mode: sessionMode, env: sessionMode === "web" ? {} : parseEnv(env) };
      if (inTempFolder) {
        const { home } = await api("/api/v1/fs/dirs", {}, activeConnection) as DirListing;
        const suffix = crypto.getRandomValues(new Uint32Array(2)).join("-");
        const folder = await createDirectory(activeConnection, home, `orbit-tmp-${suffix}`);
        tempCwd = folder.path;
      }
      const workdir = tempCwd ?? cwd.trim();
      if (workdir) body.cwd = workdir;
      const session = await api("/api/v1/sessions", { method: "POST", body: JSON.stringify(body) }, activeConnection) as Session;
      setMessage(`created ${session.id} ${session.name}`);
      setEnv("");
      setCreateOpen(false);
      const nextKey = connectionKey(activeConnection.id, session.id);
      setSessions(items => [{ ...session, key: nextKey, connection: activeConnection }, ...items.filter(item => item.key !== nextKey)]);
      setSelectedKey(nextKey);
      setFileEditorOpen(false);
      setDetailOpen(true);
    } catch (err) {
      if (tempCwd) setCwd(tempCwd);
      setRunError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  async function deleteSession(session: ConnectedSession) {
    if (deletingSessionKey) return;
    setDeletingSessionKey(session.key);
    try {
      await api(`/api/v1/sessions/${encodeURIComponent(session.id)}`, { method: "DELETE" }, session.connection);
      setSessions(items => items.filter(item => item.key !== session.key));
      setMessage(`removed ${session.id}`);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : String(err));
    } finally {
      setDeletingSessionKey(null);
    }
  }

  async function loadDirs(path?: string) {
    if (!activeConnection) return;
    const request = ++dirRequest.current;
    setDirBusy(true);
    setDirError("");
    try {
      const query = path ? `?path=${encodeURIComponent(path)}` : "";
      let listing = await api(`/api/v1/fs/dirs${query}`, {}, activeConnection) as DirListing;
      if (!path && listing.home && listing.path !== listing.home) {
        listing = await api(`/api/v1/fs/dirs?path=${encodeURIComponent(listing.home)}`, {}, activeConnection) as DirListing;
      }
      if (request === dirRequest.current) setDirListing(listing);
    } catch (err) {
      if (request === dirRequest.current) setDirError(fileOperationError(err));
    } finally {
      if (request === dirRequest.current) setDirBusy(false);
    }
  }

  function openFolderPicker() {
    setDirListing(null);
    setFolderOpen(true);
    void loadDirs(cwd.trim() || undefined);
  }

  useEffect(() => {
    if (!activeConnectionId && connections[0]) setActiveConnectionId(connections[0].id);
  }, [activeConnectionId, connections]);
  useEffect(() => { if (authed) void loadBackends(); }, [authed, activeConnection]);
  useEffect(() => { if (authed) void load(); }, [authed, showAll, activeConnection]);
  useEffect(() => {
    if (!pushTarget) return;
    const target = sessions.find(session => session.id === pushTarget.session &&
      session.connection.id === pushTarget.connection && session.mode === "web");
    if (!target) return;
    const url = new URL(location.href);
    url.searchParams.delete("orbitSession");
    url.searchParams.delete("orbitConnection");
    history.replaceState(history.state, "", url);
    setPushTarget(null);
    setSelectedKey(target.key);
    setDetailOpen(true);
  }, [sessions, pushTarget]);
  useEffect(() => {
    if (selectedKey && !sessions.some((session) => session.key === selectedKey)) {
      setSelectedKey(null);
      closeDetail();
    }
  }, [sessions, selectedKey]);
  useEffect(() => {
    if (!backends.some((backend) => backend.id === tool)) setTool(backends[0]?.id ?? "codex");
  }, [backends, tool]);
  useEffect(() => {
    detailOpenRef.current = detailOpen;
  }, [detailOpen]);
  useEffect(() => {
    if (detailOpen && window.matchMedia("(max-width: 820px)").matches && !mobileDetailHistoryRef.current) {
      pushDetailHistory();
      mobileDetailHistoryRef.current = true;
    }
    if (!detailOpen) { mobileDetailHistoryRef.current = false; cancelDetailHistory(); }
  }, [detailOpen]);
  useEffect(() => {
    const onPopState = (event: PopStateEvent) => {
      if (dialogHandledBack(event)) return;
      if (!detailOpenRef.current || !mobileDetailHistoryRef.current || event.state?.orbitDetail) return;
      mobileDetailHistoryRef.current = false;
      setDetailOpen(false);
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);
  useEffect(() => {
    localStorage.setItem(MASTER_PANE_WIDTH_KEY, String(masterPaneWidth));
  }, [masterPaneWidth]);
  useEffect(() => {
    if (!messageState.text) return;
    const timer = window.setTimeout(() => {
      setMessageState((prev) => (prev.epoch === messageState.epoch ? { text: "", epoch: prev.epoch } : prev));
    }, 5000);
    return () => window.clearTimeout(timer);
  }, [messageState]);
  useEffect(() => {
    const onResize = () => {
      setMasterPaneWidth((width) => clampMasterPaneWidth(width));
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  const sessionsOpen = !fileEditorOpen;
  const actionSession = sessionActions && sessions.find(session => session.key === sessionActions.key);
  const sessionListLabel = sessionsCollapsed ? "Show session list" : "Hide session list";
  function changeSessionList(collapsed: boolean) {
    if (collapsed === sessionsCollapsed) return;
    focusSessionListToggle.current = true;
    closeSessionActions();
    setSessionsCollapsed(collapsed);
  }
  const sessionListButton = <button
    type="button"
    className={`iconButton sessionListToggle${sessionsCollapsed ? " floatingSessionListToggle" : ""}`}
    ref={sessionListToggleRef}
    title={sessionListLabel}
    aria-label={sessionListLabel}
    aria-controls="session-list-pane"
    aria-expanded={!sessionsCollapsed}
    onClick={() => changeSessionList(!sessionsCollapsed)}
  >
    {sessionsCollapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
  </button>;
  function toggleTheme() {
    const theme = darkTheme ? "light" : "dark";
    document.documentElement.dataset.theme = theme;
    setDarkTheme(theme === "dark");
    try { localStorage.setItem("orbit.theme", theme); } catch {}
  }

  if (!authed) return <Login onLogin={addConnection} themeButton={
    <button
      type="button"
      className="iconButton themeToggle"
      title={darkTheme ? "Switch to light mode" : "Switch to dark mode"}
      aria-label="Dark mode"
      aria-pressed={darkTheme}
      onClick={toggleTheme}
    >
      {darkTheme ? <Sun size={17} /> : <Moon size={17} />}
    </button>
  } />;

  const listHeader = <div className="workspaceListHeader">
    <strong>Orbit</strong>
    <button type="button" className="iconButton" title="Orbit menu" aria-label="Orbit menu" aria-haspopup="dialog" aria-expanded={settingsOpen} onClick={() => { closeSessionActions(); setSettingsOpen(true); }}>
      <Menu size={19} />
    </button>
  </div>;

  return <main className={`app${detailOpen ? " mobileDetailOpen" : ""}`}>
    {message && <div className="statusLine">
      <span className="statusLineText">{message}</span>
      <button className="statusLineClose" title="Dismiss" onClick={() => setMessageState((prev) => ({ text: "", epoch: prev.epoch }))}>
        <X size={14} />
      </button>
    </div>}
    <section className={`layout${detailOpen ? " showDetail" : ""}${sessionsOpen && sessionsCollapsed ? " sessionsCollapsed" : ""}`} style={layoutStyle}>
      {fileEditorOpen && activeConnection ? <FileWorkspace
          key={activeConnection.id}
          listHeader={listHeader}
          connection={activeConnection}
          onSessions={() => { setFileEditorOpen(false); setDetailOpen(false); }}
          detailOpen={detailOpen}
          masterPaneWidth={masterPaneWidth}
          onMasterPaneWidth={setMasterPaneWidth}
          onDetailOpen={() => setDetailOpen(true)}
          onBack={closeDetail}
        /> : <>
        <div className="masterPane" id="session-list-pane">
          {listHeader}
          <div className="paneTabs">
            <button className="activeButton"><TerminalIcon size={14} />Sessions</button>
            <button onClick={() => { closeSessionActions(); setFileEditorOpen(true); setDetailOpen(false); }}><FolderOpen size={14} />Files</button>
            {!sessionsCollapsed && sessionListButton}
          </div>
          <div className="sessionListHeader paneListControls">
            <button className="primaryButton" title="New session" disabled={busy} onClick={() => { setRunError(""); setSessionMode(null); setCreateOpen(true); }}><Plus size={16} />New session</button>
          </div>
          <div className="sessions paneList">
            {sessions.map(session => {
              const isSelected = session.key === selectedKey;
              return <div className="sessionCard" key={session.key}>
                <button type="button" className={isSelected ? "row paneListItem active" : "row paneListItem"} aria-current={isSelected ? "true" : undefined} onClick={() => {
                  closeSessionActions();
                  setSelectedKey(session.key);
                  setDetailOpen(true);
                }}>
                  <span className="sessionName" title={session.name}>{session.name}</span>
                  <span className={`pill ${session.status}`}>{session.status}</span>
                  <span className="sessionMeta"><span className="sessionMode">{session.mode === "web" ? "Web" : "CLI"}</span><span>{session.tool}</span><span className="sessionHost" title={session.connection.label}>{session.connection.label}</span></span>
                  <code className="sessionCwd" title={session.cwd}>{session.cwd}</code>
                </button>
                <button
                  type="button"
                  className="sessionCardActions iconButton"
                  aria-label={`Actions for ${session.name}`}
                  aria-haspopup="dialog"
                  aria-expanded={sessionActions?.key === session.key}
                  title="Session actions"
                  onClick={event => {
                    const trigger = event.currentTarget;
                    const mobile = window.matchMedia("(max-width: 820px)").matches;
                    setSessionActions(current => current?.key === session.key ? null : { key: session.key, trigger, mobile });
                  }}
                >
                  <MoreHorizontal size={18} />
                </button>
              </div>;
            })}
          </div>
        </div>
        <PaneResizer width={masterPaneWidth} onWidthChange={setMasterPaneWidth} controls="session-list-pane" onCollapse={() => changeSessionList(true)} />
        <div className="workPane sessionWorkPane">
          {sessionsCollapsed && sessionListButton}
          {selected ? <SessionPane
            session={selected}
            reload={load}
            onBack={closeDetail}
            onSessionChange={session => setSessions(items => items.map(item => item.key === selected.key ? { ...session, connection: selected.connection, key: selected.key } : item))}
            onSessionFork={(session, open) => {
              const key = connectionKey(selected.connection.id, session.id);
              const branch = { ...session, key, connection: selected.connection };
              setSessions(items => [branch, ...items.filter(item => item.key !== key)]);
              if (open) setSelectedKey(key);
            }}
          /> : <div className="empty"><TerminalIcon />Select a session</div>}
        </div>
      </>}
    </section>
    {sessionsOpen && sessionActions && actionSession && <SessionActions
      key={actionSession.key}
      sessionName={actionSession.name}
      trigger={sessionActions.trigger}
      mobile={sessionActions.mobile}
      deleting={deletingSessionKey !== null}
      pushAction={actionSession.mode === "web" && actionSession.status === "running"
        ? <SessionPushToggle id={actionSession.id} connection={actionSession.connection} /> : null}
      onClose={closeSessionActions}
      onDetach={selectedKey === actionSession.key ? () => {
        closeSessionActions();
        setSelectedKey(null);
        closeDetail();
      } : undefined}
      onDelete={() => {
        closeSessionActions();
        void deleteSession(actionSession);
      }}
    />}
    {settingsOpen && <OrbitMenu
      connections={connections}
      activeConnectionId={activeConnection?.id ?? ""}
      darkTheme={darkTheme}
      onToggleTheme={toggleTheme}
      onClose={() => setSettingsOpen(false)}
      onSelect={id => {
        setSettingsOpen(false);
        if (id === activeConnection?.id) return;
        selectActiveConnection(id);
        setFileEditorOpen(false);
        closeDetail();
      }}
      onRemove={removeConnection}
      onAdd={() => { setEditingConnection(null); setSettingsOpen(false); setConnectionOpen(true); }}
      onEdit={connection => { setEditingConnection(connection); setSettingsOpen(false); setConnectionOpen(true); }}
    />}
    {createOpen && activeConnection && <NewSessionModal
      connection={activeConnection}
      backends={backends}
      tool={tool}
      cwd={cwd}
      env={env}
      busy={busy}
      error={runError}
      sessionMode={sessionMode}
      onSessionMode={setSessionMode}
      onTool={(value) => { setTool(value); setSessionMode(null); }}
      onCwd={setCwd}
      onEnv={setEnv}
      onBrowse={openFolderPicker}
      onClose={() => setCreateOpen(false)}
      onRun={() => void runSession()}
      onRunInTempFolder={() => void runSession(true)}
    />}
    {folderOpen && activeConnection && <FolderPicker
      key={activeConnection.id}
      connection={activeConnection}
      listing={dirListing}
      busy={dirBusy}
      loadError={dirError}
      selected={cwd}
      onClose={() => setFolderOpen(false)}
      onLoad={loadDirs}
      onSelect={(path) => { setCwd(path); setFolderOpen(false); }}
    />}
    {connectionOpen && <ConnectionModal
      initial={editingConnection}
      onClose={() => { setConnectionOpen(false); setEditingConnection(null); }}
      onConnect={async (input) => {
        await addConnection(input);
        setConnectionOpen(false);
        setEditingConnection(null);
        setMessage(`connected ${input.label || input.url}`);
      }}
    />}
  </main>;
}

function PaneResizer({ width, onWidthChange, onCollapse, controls }: {
  width: number;
  onWidthChange: (width: number) => void;
  onCollapse?: () => void;
  controls?: string;
}) {
  const dragRef = useRef<{ pointerId: number; startX: number; startWidth: number; layout: HTMLElement; left: number } | null>(null);

  function clearDrag() {
    if (!dragRef.current) return;
    dragRef.current.layout.style.removeProperty("--master-pane-preview");
    dragRef.current = null;
    document.body.classList.remove("paneResizing");
  }

  useEffect(() => clearDrag, []);

  function commitWidth(value: number) {
    onWidthChange(clampMasterPaneWidth(value));
  }

  return <div
    className="paneResizer"
    role="separator"
    aria-orientation="vertical"
    aria-label="Resize panes"
    aria-controls={controls}
    aria-valuemin={onCollapse ? 0 : MIN_MASTER_PANE_WIDTH}
    aria-valuemax={maxMasterPaneWidth()}
    aria-valuenow={width}
    tabIndex={0}
    onKeyDown={(event) => {
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        commitWidth(width - (event.shiftKey ? 80 : 20));
      }
      if (event.key === "ArrowRight") {
        event.preventDefault();
        commitWidth(width + (event.shiftKey ? 80 : 20));
      }
      if (event.key === "Home") {
        event.preventDefault();
        if (onCollapse) onCollapse();
        else commitWidth(MIN_MASTER_PANE_WIDTH);
      }
      if (event.key === "End") {
        event.preventDefault();
        commitWidth(maxMasterPaneWidth());
      }
    }}
    onPointerDown={(event) => {
      const layout = event.currentTarget.parentElement;
      if (event.button !== 0 || dragRef.current || !layout) return;
      event.preventDefault();
      dragRef.current = { pointerId: event.pointerId, startX: event.clientX, startWidth: width, layout, left: layout.getBoundingClientRect().left };
      event.currentTarget.setPointerCapture(event.pointerId);
      document.body.classList.add("paneResizing");
    }}
    onPointerMove={(event) => {
      const drag = dragRef.current;
      if (!drag || drag.pointerId !== event.pointerId) return;
      const value = drag.startWidth + event.clientX - drag.startX;
      const preview = onCollapse ? Math.max(0, Math.min(value, maxMasterPaneWidth())) : clampMasterPaneWidth(value);
      drag.layout.style.setProperty("--master-pane-preview", `${preview}px`);
    }}
    onPointerUp={(event) => {
      const drag = dragRef.current;
      if (!drag || drag.pointerId !== event.pointerId) return;
      clearDrag();
      if (onCollapse && event.clientX - drag.left <= SESSION_COLLAPSE_EDGE) onCollapse();
      else commitWidth(drag.startWidth + event.clientX - drag.startX);
    }}
    onPointerCancel={event => { if (dragRef.current?.pointerId === event.pointerId) clearDrag(); }}
    onLostPointerCapture={event => { if (dragRef.current?.pointerId === event.pointerId) clearDrag(); }}
  />;
}

function SessionActions({ sessionName, trigger, mobile, deleting, pushAction, onClose, onDetach, onDelete }: {
  sessionName: string;
  trigger: HTMLButtonElement;
  mobile: boolean;
  deleting: boolean;
  pushAction: React.ReactNode;
  onClose: () => void;
  onDetach?: () => void;
  onDelete: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  useDialogHistory(onClose, mobile);
  const dismiss = useDialogDismiss(onClose);

  React.useLayoutEffect(() => {
    const breakpoint = window.matchMedia("(max-width: 820px)");
    breakpoint.addEventListener("change", onClose);
    const dialog = dialogRef.current;
    const dropdown = dropdownRef.current;
    if (dialog) dialog.showModal();
    if (dropdown) {
      function position() {
        if (!dropdown) return;
        const anchor = trigger.getBoundingClientRect();
        const { offsetWidth, offsetHeight } = dropdown;
        const left = Math.max(8, Math.min(anchor.right - offsetWidth, window.innerWidth - offsetWidth - 8));
        const below = anchor.bottom + 4;
        const top = below + offsetHeight <= window.innerHeight - 8 ? below : Math.max(8, anchor.top - offsetHeight - 4);
        dropdown.style.left = `${left}px`;
        dropdown.style.top = `${top}px`;
      }
      function onToggle(event: ToggleEvent) {
        if (event.newState === "closed") onClose();
      }
      dropdown.showPopover();
      position();
      const firstAction = dropdown.querySelector<HTMLButtonElement>("button:not(:disabled)");
      firstAction?.focus({ preventScroll: true });
      dropdown.addEventListener("toggle", onToggle);
      window.addEventListener("resize", position);
      window.addEventListener("scroll", position, true);
      return () => {
        breakpoint.removeEventListener("change", onClose);
        dropdown.removeEventListener("toggle", onToggle);
        window.removeEventListener("resize", position);
        window.removeEventListener("scroll", position, true);
        if (dropdown.matches(":popover-open")) dropdown.hidePopover();
      };
    }
    return () => {
      breakpoint.removeEventListener("change", onClose);
      dialog?.close();
    };
  }, [trigger, onClose]);

  const actions = <div className="sessionCardActionButtons">
    {pushAction}
    {onDetach && <button type="button" onClick={onDetach}><LogOut size={15} />Detach</button>}
    <button type="button" className="dangerButton" disabled={deleting} onClick={onDelete}><Trash2 size={15} />Delete session</button>
  </div>;

  return mobile ? <dialog
    className="workspaceDialog sessionActionsDialog"
    ref={dialogRef}
    aria-label="Session actions"
    {...dismiss}
  >
    <div className="modalTop">
      <strong>{sessionName}</strong>
      <button type="button" className="iconButton" aria-label="Close session actions" onClick={onClose}><X size={16} /></button>
    </div>
    {actions}
  </dialog> : <div
    className="sessionActionsDropdown"
    role="dialog"
    aria-label="Session actions"
    ref={dropdownRef}
    popover="auto"
    onKeyDown={event => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      onClose();
      trigger.focus({ preventScroll: true });
    }}
  >
    {actions}
  </div>;
}

function OrbitMenu({ connections, activeConnectionId, darkTheme, onToggleTheme, onClose, onSelect, onRemove, onAdd, onEdit }: {
  connections: OrbitConnection[];
  activeConnectionId: string;
  darkTheme: boolean;
  onToggleTheme: () => void;
  onClose: () => void;
  onSelect: (id: string) => void;
  onRemove: (id: string) => void;
  onAdd: () => void;
  onEdit: (connection: OrbitConnection) => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  useDialogHistory(onClose);
  const dismiss = useDialogDismiss(onClose);
  React.useLayoutEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  return <dialog
    className="workspaceDialog"
    ref={dialogRef}
    aria-labelledby="orbit-menu-title"
    {...dismiss}
  >
    <div className="orbitMenuContent">
      <div className="modalTop">
        <strong id="orbit-menu-title">Orbit menu</strong>
        <button type="button" className="iconButton" aria-label="Close Orbit menu" onClick={onClose}><X size={16} /></button>
      </div>
      <div className="orbitMenuActions">
        <button type="button" aria-pressed={darkTheme} onClick={onToggleTheme}>{darkTheme ? <Sun size={16} /> : <Moon size={16} />}Dark mode</button>
        <button type="button" onClick={() => window.location.reload()}><RefreshCcw size={16} />Refresh</button>
      </div>
      <div className="orbitMenuServers">
        <div className="orbitMenuServersHeading">
          <h2>Orbitd servers</h2>
          <button type="button" onClick={onAdd}><Plus size={16} />Add server</button>
        </div>
        {connections.map(connection => {
          const active = connection.id === activeConnectionId;
          return <div className={`orbitServerRow${active ? " active" : ""}`} key={connection.id}>
            <button type="button" className="orbitServerSelect" aria-label={connection.label} aria-current={active ? "true" : undefined} onClick={() => onSelect(connection.id)}>
              <Server size={16} />
              <span className="orbitServerIdentity"><strong>{connection.label}</strong><code>{connection.url}</code></span>
              <span className={`pill${active ? " running" : ""}`}>{active ? "Active" : "Saved"}</span>
            </button>
            <button type="button" className="iconButton" aria-label={`Edit ${connection.label}`} onClick={() => onEdit(connection)}><Pencil size={16} /></button>
            <button type="button" className="iconButton" aria-label={`Remove ${connection.label}`} onClick={() => onRemove(connection.id)}><Trash2 size={16} /></button>
          </div>;
        })}
      </div>
    </div>
  </dialog>;
}

function NewSessionModal(props: {
  connection: OrbitConnection;
  backends: AgentBackend[];
  tool: string;
  sessionMode: "cli" | "web";
  onSessionMode: (value: "cli" | "web") => void;
  cwd: string;
  env: string;
  busy: boolean;
  error: string;
  onTool: (value: string) => void;
  onCwd: (value: string) => void;
  onEnv: (value: string) => void;
  onBrowse: () => void;
  onClose: () => void;
  onRun: () => void;
  onRunInTempFolder: () => void;
}) {
  const supportsWeb = props.backends.some(backend => backend.id === "codex" && backend.modes?.includes("web"));
  return <ModalBackdrop labelledBy="new-session-title" close={props.onClose} locked={props.busy}>
    <form className="sessionModal" onSubmit={(event) => { event.preventDefault(); props.onRun(); }}>
      <div className="modalTop">
        <strong id="new-session-title">New session</strong>
        <button type="button" title="Close" onClick={props.onClose}><X size={16} /></button>
      </div>
      <div className="modalContext" title={props.connection.url}>{props.connection.label} · {props.connection.url}</div>
      <label className="fieldLabel">
        <span>Backend</span>
        <select value={props.tool} onChange={(event) => props.onTool(event.target.value)}>
          {props.backends.map((backend) => <option value={backend.id} key={backend.id}>{backend.name || backend.id}</option>)}
        </select>
      </label>
      {props.tool === "codex" && <fieldset className="sessionModeField">
        <legend>Open with</legend>
        <div className="sessionModeOptions">
          <label>
            <input type="radio" name="session-mode" checked={props.sessionMode === "web"} disabled={!supportsWeb} onChange={() => props.onSessionMode("web")} />
            <MessageSquare size={17} />Web · Chat
          </label>
          <label>
            <input type="radio" name="session-mode" checked={props.sessionMode === "cli"} onChange={() => props.onSessionMode("cli")} />
            <TerminalIcon size={17} />CLI · Terminal
          </label>
        </div>
        {props.sessionMode === "web" && <small>새 대화 기본 권한: YOLO · 전체 접근 · 승인 안 함</small>}
        {!supportsWeb && <small>Web mode requires an updated orbitd connected to a Codex daemon.</small>}
      </fieldset>}
      <label className="fieldLabel">
        <span>Working directory</span>
        <div className="cwdField">
          <input placeholder="cwd" value={props.cwd} onChange={(event) => props.onCwd(event.target.value)} />
          <button type="button" title="Browse folders" onClick={props.onBrowse}><FolderOpen size={16} /></button>
        </div>
      </label>
      {props.sessionMode === "cli" && <label className="fieldLabel">
        <span>Environment</span>
        <input placeholder="KEY=VALUE" value={props.env} onChange={(event) => props.onEnv(event.target.value)} />
      </label>}
      {props.error && <div className="folderError" role="alert">{props.error}</div>}
      <div className="modalActions">
        <button type="button" className="sessionTempRun" disabled={props.busy} onClick={props.onRunInTempFolder} title="Create a folder in the server home directory and run there"><FolderPlus size={16} />Run in temp folder</button>
        <button type="button" onClick={props.onClose}>Cancel</button>
        <button className="primaryButton" disabled={props.busy}><PlugZap size={16} />Run</button>
      </div>
    </form>
  </ModalBackdrop>;
}

function FileWorkspace(props: {
  listHeader: React.ReactNode;
  connection: OrbitConnection;
  initialPath?: string;
  onSessions: () => void;
  detailOpen: boolean;
  masterPaneWidth: number;
  onMasterPaneWidth: (width: number) => void;
  onDetailOpen: () => void;
  onBack: () => void;
}) {
  const { connection, initialPath, onSessions, detailOpen, masterPaneWidth, onMasterPaneWidth, onDetailOpen, onBack } = props;
  const [listing, setListing] = useState<ListEntriesResponse | null>(null);
  const [listBusy, setListBusy] = useState(false);
  const [tree, setTree] = useState<EntryTree>({});
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
  const [loadingPaths, setLoadingPaths] = useState<Set<string>>(() => new Set());
  const [openedFile, setOpenedFile] = useState<OpenedFile | null>(null);
  const [editContent, setEditContent] = useState("");
  const [saving, setSaving] = useState(false);
  const [opening, setOpening] = useState(false);
  const [error, setError] = useState("");
  const [saveError, setSaveError] = useState<{ path: string; message: string } | null>(null);
  const [viewMode, setViewMode] = useState<"edit" | "view">("edit");
  const [creation, setCreation] = useState<{ kind: "folder" | "file"; parent: string } | null>(null);
  const [selectedFolder, setSelectedFolder] = useState<string | null>(null);
  const [draggedFile, setDraggedFile] = useState<{ path: string; parent: string } | null>(null);
  const [dropFolder, setDropFolder] = useState<string | null>(null);
  const [moving, setMoving] = useState(false);
  const [mobile, setMobile] = useState(() => window.matchMedia("(max-width: 820px)").matches);

  useEffect(() => {
    const breakpoint = window.matchMedia("(max-width: 820px)");
    const update = () => setMobile(breakpoint.matches);
    breakpoint.addEventListener("change", update);
    update();
    return () => breakpoint.removeEventListener("change", update);
  }, []);

  async function loadEntries(path?: string, options: { root?: boolean; keepError?: boolean } = {}) {
    const key = path ?? "__root__";
    if (options.root) setListBusy(true);
    setLoadingPaths((current) => new Set(current).add(key));
    try {
      const query = new URLSearchParams({ include_hidden: "true" });
      if (path) query.set("path", path);
      const response = await api(`/api/v1/fs/entries?${query}`, {}, connection) as ListEntriesResponse;
      setListing(current => options.root || !current || current.path === response.path ? response : {
        ...current,
        can_create_file: response.can_create_file ?? current.can_create_file,
        can_move_file: response.can_move_file ?? current.can_move_file
      });
      setTree((current) => ({ ...current, [response.path]: response.entries }));
      setExpanded((current) => {
        const next = new Set(current);
        next.add(response.path);
        return next;
      });
      if (!options.keepError) setError("");
      return response;
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      return null;
    } finally {
      if (options.root) setListBusy(false);
      setLoadingPaths((current) => {
        const next = new Set(current);
        next.delete(key);
        return next;
      });
    }
  }

  async function resetRoot(path?: string) {
    setSelectedFolder(null);
    setTree({});
    setExpanded(new Set());
    await loadEntries(path, { root: true });
  }

  async function resetHome() {
    setTree({});
    setExpanded(new Set());
    const response = await loadEntries(undefined, { root: true });
    if (response?.home && response.home !== response.path) {
      await resetRoot(response.home);
    }
  }

  async function toggleDir(entry: FsEntry) {
    setSelectedFolder(entry.path);
    if (expanded.has(entry.path)) {
      setExpanded((current) => {
        const next = new Set(current);
        next.delete(entry.path);
        return next;
      });
      return;
    }
    if (tree[entry.path]) {
      setExpanded((current) => new Set(current).add(entry.path));
      return;
    }
    await loadEntries(entry.path);
  }

  async function openFile(path: string) {
    if (moving || opening) return;
    if (openedFile && editContent !== openedFile.savedContent && !window.confirm("Discard unsaved changes?")) return;
    setSaveError(null);
    const kind = getFileViewKind(path);
    if (kind === "image") {
      setOpenedFile({ path, content: "", savedContent: "" });
      setEditContent("");
      setViewMode("edit");
      onDetailOpen();
      setError("");
      return;
    }
    setOpening(true);
    try {
      const result = await api(`/api/v1/fs/files?path=${encodeURIComponent(path)}`, {}, connection) as { path: string; content: string };
      setOpenedFile({ path: result.path, content: result.content, savedContent: result.content });
      setEditContent(result.content);
      setViewMode("edit");
      onDetailOpen();
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setOpening(false);
    }
  }

  async function saveFile() {
    if (!openedFile || moving) return;
    setSaving(true);
    setSaveError(null);
    try {
      await api("/api/v1/fs/files", {
        method: "PUT",
        body: JSON.stringify({ path: openedFile.path, content: editContent })
      }, connection);
      setOpenedFile(current => current?.path === openedFile.path ? { ...current, savedContent: editContent } : current);
    } catch (err) {
      setSaveError({ path: openedFile.path, message: err instanceof Error ? err.message : String(err) });
    } finally {
      setSaving(false);
    }
  }

  function clearDrag() {
    setDraggedFile(null);
    setDropFolder(null);
  }

  function folderDropHandlers(parent: string): React.HTMLAttributes<HTMLButtonElement> {
    if (!draggedFile || draggedFile.parent === parent || moving || saving || opening || loadingPaths.size) return {};
    return {
      onDragOver(event) {
        event.preventDefault();
        event.dataTransfer.dropEffect = "move";
        setDropFolder(parent);
      },
      onDragLeave(event) {
        const next = event.relatedTarget;
        if (!(next instanceof Node) || !event.currentTarget.contains(next)) {
          setDropFolder(current => current === parent ? null : current);
        }
      },
      async onDrop(event) {
        event.preventDefault();
        clearDrag();
        setMoving(true);
        setError("");
        try {
          const result = await api("/api/v1/fs/files/move", {
            method: "POST",
            body: JSON.stringify({ path: draggedFile.path, parent })
          }, connection) as { path: string };
          setOpenedFile(current => current?.path === draggedFile.path ? { ...current, path: result.path } : current);
          setSaveError(current => current?.path === draggedFile.path ? null : current);
          await Promise.all([
            loadEntries(draggedFile.parent, { keepError: true }),
            loadEntries(parent, { keepError: true })
          ]);
        } catch (err) {
          setError(fileOperationError(err));
        } finally {
          setMoving(false);
        }
      }
    };
  }

  useEffect(() => { initialPath ? void resetRoot(initialPath) : void resetHome(); }, []);

  const isDirty = openedFile !== null && editContent !== openedFile.savedContent;
  const fileName = openedFile?.path.split(/[\\/]/).filter(Boolean).at(-1) ?? "No file";
  const lineCount = editContent ? editContent.split("\n").length : 0;
  const rootEntries = listing ? tree[listing.path] ?? [] : [];
  const creationParent = selectedFolder ?? listing?.path;
  const viewKind = openedFile ? getFileViewKind(openedFile.path) : null;
  const markdownPreview = viewKind === "markdown" && viewMode === "view";
  const mobileMarkdownPreview = mobile && detailOpen && markdownPreview;
  const closePreview = () => setViewMode("edit");
  const previewButton = useRef<HTMLButtonElement>(null);
  const previewBack = useRef<HTMLButtonElement>(null);
  const wasPreviewing = useRef(false);
  useDialogHistory(closePreview, mobileMarkdownPreview);
  useEffect(() => {
    if (mobileMarkdownPreview) previewBack.current?.focus({ preventScroll: true });
    else if (wasPreviewing.current && mobile && detailOpen) previewButton.current?.focus({ preventScroll: true });
    wasPreviewing.current = mobileMarkdownPreview;
  }, [mobileMarkdownPreview, mobile, detailOpen]);
  const saveLabel = saving ? "Saving..." : isDirty ? "Save" : "Saved";

  function renderTree(entries: FsEntry[], parent: string, depth = 0): React.ReactNode[] {
    return entries.flatMap((entry) => {
      const isDir = entry.kind === "dir";
      const isExpanded = expanded.has(entry.path);
      const isLoading = loadingPaths.has(entry.path);
      const children = isDir && isExpanded ? tree[entry.path] ?? [] : [];
      const EntryIcon = isDir
        ? isExpanded ? ChevronDown : ChevronRight
        : getFileViewKind(entry.path) === "image" ? ImageIcon : FileText;
      const row = <button
        key={entry.path}
        type="button"
        className="fileEntryRow"
        aria-expanded={isDir ? isExpanded : undefined}
        aria-current={(isDir ? selectedFolder === entry.path : openedFile?.path === entry.path) ? "true" : undefined}
        data-drop-target={dropFolder === entry.path || undefined}
        draggable={!isDir && listing?.can_move_file === true && !saving && !opening && !moving}
        onDragStart={!isDir && listing?.can_move_file === true ? event => {
          if (moving || saving || opening) { event.preventDefault(); return; }
          event.dataTransfer.effectAllowed = "move";
          event.dataTransfer.setData("application/x-orbit-file", entry.path);
          setDraggedFile({ path: entry.path, parent });
        } : undefined}
        onDragEnd={clearDrag}
        {...(isDir ? folderDropHandlers(entry.path) : {})}
        title={entry.name}
        style={{ "--file-indent": `${depth * 12}px` } as React.CSSProperties}
        onClick={() => !moving && (isDir ? void toggleDir(entry) : void openFile(entry.path))}
      >
        <EntryIcon size={15} aria-hidden="true" />
        <span>{entry.name}</span>
      </button>;
      const childRows = isDir && isExpanded ? [
        ...(isLoading ? [<div key={`${entry.path}:loading`} className="fileEntryLoading" style={{ "--file-indent": `${depth * 14}px` } as React.CSSProperties}>Loading...</div>] : []),
        ...renderTree(children, entry.path, depth + 1)
      ] : [];
      return [row, ...childRows];
    });
  }

  return <div className={`fileWorkspace${detailOpen ? " showDetail" : ""}`}>
    <aside className="masterPane fileExplorer">
      {props.listHeader}
      <div className="paneTabs">
        <button onClick={onSessions}><TerminalIcon size={14} />Sessions</button>
        <button className="activeButton"><FolderOpen size={14} />Files</button>
      </div>
      {error && <div className="folderError" role="alert">{error}</div>}
      <div className="paneListControls">
        <button type="button" className="fileExplorerPath" title={listing?.path} aria-label="Select root folder"
          disabled={!listing || moving} aria-current={listing && !selectedFolder ? "true" : undefined}
          data-drop-target={!!listing && dropFolder === listing.path || undefined}
          {...(listing ? folderDropHandlers(listing.path) : {})}
          onClick={() => setSelectedFolder(null)}>{listing?.path || "Loading..."}</button>
        <div className="fileExplorerActions">
          <button disabled={!listing?.parent || listBusy || moving} onClick={() => listing?.parent && void resetRoot(listing.parent)}><ChevronUp size={14} />Up</button>
          <button disabled={!listing?.home || listBusy || moving} onClick={() => listing?.home && void resetRoot(listing.home)}><Home size={14} />Home</button>
          <button type="button" className="iconButton fileCreateFolderButton" title="New folder" aria-label="New folder" disabled={!creationParent || listBusy || moving} onClick={() => creationParent && setCreation({ kind: "folder", parent: creationParent })}><FolderPlus size={17} /></button>
          <button type="button" className="iconButton" title={listing && !listing.can_create_file ? "New file requires an updated orbitd" : "New file"} aria-label="New file" disabled={!listing?.can_create_file || listBusy || moving} onClick={() => creationParent && setCreation({ kind: "file", parent: creationParent })}><FilePlus size={17} /></button>
          <button className="iconButton" title="Refresh" aria-label="Refresh" disabled={listBusy || moving} onClick={() => void resetRoot(listing?.path)}><RefreshCcw size={16} /></button>
        </div>
      </div>
      <div className="fileExplorerList paneList">
        {listBusy && <div className="folderEmpty">Loading...</div>}
        {!listBusy && rootEntries.length === 0 && <div className="folderEmpty">Empty</div>}
        {!listBusy && listing && renderTree(rootEntries, listing.path)}
      </div>
    </aside>
    <PaneResizer width={masterPaneWidth} onWidthChange={onMasterPaneWidth} />
    <section className={`workPane fileEditorSurface${markdownPreview || viewKind === "image" ? " fileReading" : ""}`}>
      <div className="fileTabs">
        <button ref={previewBack} className="detailBackButton" aria-label={mobileMarkdownPreview ? "Back to editor" : "Back to Explorer"} onClick={mobileMarkdownPreview ? closePreview : onBack}><ChevronLeft size={20} /></button>
        {openedFile ? <div className={`fileTab${isDirty ? " dirty" : ""}`} title={openedFile.path}>
          {viewKind === "image" ? <ImageIcon size={14} /> : <FileText size={14} />}
          <span>{fileName}</span>
        </div> : <div className="fileTab muted">Welcome</div>}
        {openedFile && viewKind !== "image" && <button className="fileSaveButton" disabled={saving || moving || !isDirty} aria-busy={saving} aria-label={saveLabel} title={saveLabel} onClick={saveFile}>
          <Save size={16} aria-hidden="true" /><span>{saveLabel}</span>
        </button>}
        {openedFile && viewKind === "markdown" && <div className="fileViewActions">
          <button className={viewMode === "edit" ? "fileEditButton activeButton" : "fileEditButton"} aria-pressed={viewMode === "edit"} onClick={closePreview}>Edit</button>
          <button ref={previewButton} className={viewMode === "view" ? "filePreviewButton activeButton" : "filePreviewButton"} aria-label="Preview" title="Preview" aria-pressed={viewMode === "view"} onClick={() => setViewMode("view")}>
            <Eye size={18} aria-hidden="true" /><span>Preview</span>
          </button>
        </div>}
      </div>
      {openedFile ? <>
        <div className="fileBreadcrumb" title={openedFile.path}>{openedFile.path}</div>
        {saveError?.path === openedFile.path && <div className="folderError" role="alert">{saveError.message}</div>}
        {viewKind === "image" ? (
          <div className="fileImageViewer">
            <FileImage key={openedFile.path} path={openedFile.path} connection={connection} name={fileName} />
          </div>
        ) : markdownPreview ? (
          <FileMarkdownPreview source={editContent} path={openedFile.path} server={connection.url} token={connection.token} />
        ) : viewKind === "code" ? (
          <CodeEditor value={editContent} path={openedFile.path} onChange={setEditContent} />
        ) : (
          <textarea
            className="fileEditorTextarea"
            value={editContent}
            onChange={(event) => setEditContent(event.target.value)}
            spellCheck={false}
          />
        )}
        <div className="fileStatusBar">
          {viewKind !== "image" && <span>{isDirty ? "Unsaved" : "Saved"}</span>}
          {viewKind !== "image" && <span>{lineCount} lines</span>}
          <span className="fileStatusLang">{viewKind === "image" ? "Image" : viewKind === "markdown" ? "Markdown" : (getLang(openedFile.path) ?? "Text")}</span>
        </div>
      </> : <div className="fileEditorEmpty"><FileText size={32} /><span>Select a file from Explorer</span></div>}
    </section>
    {creation && <CreateFileEntryDialog
      kind={creation.kind}
      parent={creation.parent}
      connection={connection}
      onClose={() => setCreation(null)}
      onCreated={() => {
        setCreation(current => current === creation ? null : current);
        void loadEntries(creation.parent);
      }}
    />}
  </div>;
}

function CreateFileEntryDialog({ kind, parent, connection, onClose, onCreated }: {
  kind: "folder" | "file";
  parent: string;
  connection: OrbitConnection;
  onClose: () => void;
  onCreated: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const submitting = useRef(false);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useDialogHistory(onClose);
  React.useLayoutEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal();
    inputRef.current?.focus();
    return () => dialog?.close();
  }, []);

  async function create() {
    const trimmed = name.trim();
    if (!trimmed || submitting.current) return;
    if (trimmed === "." || trimmed === ".." || /[/\\]/.test(trimmed)) {
      setError("Enter a single name without a path.");
      return;
    }
    submitting.current = true;
    setBusy(true);
    setError("");
    try {
      await api(kind === "folder" ? "/api/v1/fs/dirs" : "/api/v1/fs/files", {
        method: "POST",
        body: JSON.stringify({ parent, name: trimmed }),
      }, connection);
      onCreated();
    } catch (err) {
      setError(fileOperationError(err));
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  const dismiss = useDialogDismiss(onClose, !busy);
  return <dialog className="workspaceDialog" ref={dialogRef} aria-labelledby="file-create-title" {...dismiss}>
    <form className="fileCreateForm" onSubmit={event => { event.preventDefault(); void create(); }}>
      <div className="modalTop">
        <strong id="file-create-title">{kind === "folder" ? "New folder" : "New file"}</strong>
        <button type="button" className="iconButton" aria-label="Close" disabled={busy} onClick={onClose}><X size={16} /></button>
      </div>
      <div className="modalContext">{parent}</div>
      <label className="fieldLabel">
        <span>Name</span>
        <input ref={inputRef} value={name} readOnly={busy} onChange={event => { setName(event.target.value); setError(""); }} />
      </label>
      {error && <div className="folderError" role="alert">{error}</div>}
      <div className="modalActions">
        <button type="button" onClick={onClose} disabled={busy}>Cancel</button>
        <button type="submit" className="primaryButton" disabled={busy || !name.trim()}>{busy ? "Creating…" : "Create"}</button>
      </div>
    </form>
  </dialog>;
}

function CodeEditor({ value, path, onChange }: {
  value: string;
  path: string;
  onChange: (v: string) => void;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);
  const skipRef = useRef(false);
  const onChangeRef = useRef(onChange);
  useEffect(() => { onChangeRef.current = onChange; });

  useEffect(() => {
    if (!hostRef.current) return;
    const view = new EditorView({
      doc: value,
      extensions: [
        basicSetup,
        getCmLanguage(path),
        cmTheme,
        syntaxHighlighting(cmHighlight, { fallback: false }),
        search({ top: true }),
        EditorView.contentAttributes.of({ autocorrect: "off", autocapitalize: "off", spellcheck: "false" }),
        EditorView.updateListener.of((u) => {
          if (u.docChanged && !skipRef.current) onChangeRef.current(u.state.doc.toString());
        }),
      ],
      parent: hostRef.current,
    });
    viewRef.current = view;
    view.focus();
    return () => { view.destroy(); viewRef.current = null; };
  }, [path]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const current = view.state.doc.toString();
    if (current === value) return;
    skipRef.current = true;
    view.dispatch({ changes: { from: 0, to: current.length, insert: value } });
    skipRef.current = false;
  }, [value]);

  return <div ref={hostRef} className="codeEditorWrapper" />;
}

function FolderPicker(props: {
  connection: OrbitConnection;
  listing: DirListing | null;
  busy: boolean;
  loadError: string;
  selected: string;
  onClose: () => void;
  onLoad: (path?: string) => void;
  onSelect: (path: string) => void;
}) {
  const [newFolder, setNewFolder] = useState("");
  const [error, setError] = useState("");
  const favoritesKey = `orbit.folderFavorites.${props.connection.id}`;
  const [favorites, setFavorites] = useState<string[]>(() => {
    try {
      const stored: unknown = JSON.parse(localStorage.getItem(favoritesKey) || "[]");
      return Array.isArray(stored) ? [...new Set(stored.filter((path): path is string => typeof path === "string" && path.startsWith("/")))] : [];
    } catch {
      return [];
    }
  });
  const current = props.listing?.path ?? props.selected;
  const currentFavorite = !!props.listing?.path && favorites.includes(props.listing.path);
  function toggleFavorite(path: string) {
    const next = favorites.includes(path) ? favorites.filter(favorite => favorite !== path) : [...favorites, path];
    try {
      localStorage.setItem(favoritesKey, JSON.stringify(next));
      setFavorites(next);
      setError("");
    } catch {
      setError("Could not save favorites in this browser.");
    }
  }
  async function createFolder() {
    if (!props.listing?.path || !newFolder.trim()) return;
    try {
      const created = await createDirectory(props.connection, props.listing.path, newFolder.trim());
      setNewFolder("");
      setError("");
      props.onSelect(created.path);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  return <ModalBackdrop labelledBy="folder-picker-title" close={props.onClose}>
    <div className="folderPicker">
      <div className="folderTop">
        <strong id="folder-picker-title">Working directory</strong>
        <button title="Close" onClick={props.onClose}><X size={16} /></button>
      </div>
      <div className="folderLocation">
        <div className="folderPath" title={current}>{current || (props.busy ? "Loading..." : "—")}</div>
        <button type="button" className="iconButton folderFavoriteToggle" aria-label="Favorite current folder"
          title={currentFavorite ? "Remove current folder from favorites" : "Add current folder to favorites"}
          aria-pressed={currentFavorite} disabled={!props.listing?.path || props.busy}
          onClick={() => props.listing?.path && toggleFavorite(props.listing.path)}>
          <Star size={16} fill={currentFavorite ? "currentColor" : "none"} aria-hidden="true" />
        </button>
      </div>
      <div className="folderActions">
        <button disabled={!props.listing?.parent || props.busy} onClick={() => props.listing?.parent && props.onLoad(props.listing.parent)}><ChevronUp size={16} />Up</button>
        <button disabled={!props.listing?.home || props.busy} onClick={() => props.listing?.home && props.onLoad(props.listing.home)}><Home size={16} />Home</button>
        <button disabled={!props.listing?.path || props.busy} onClick={() => props.listing?.path && props.onSelect(props.listing.path)}><Check size={16} />Use</button>
      </div>
      <form className="folderCreate" onSubmit={(event) => { event.preventDefault(); void createFolder(); }}>
        <input placeholder="new empty folder" value={newFolder} onChange={(event) => setNewFolder(event.target.value)} />
        <button disabled={!props.listing?.path || !newFolder.trim() || props.busy}><FolderOpen size={16} />Create</button>
      </form>
      {(error || props.loadError) && <div className="folderError" role="alert">{error || props.loadError}</div>}
      <div className="folderList">
        {favorites.length > 0 && <section className="folderFavorites" aria-label="Favorites">
          <strong>Favorites</strong>
          <ul>{favorites.map(path => <li key={path}>
            <button type="button" className="folderRow" title={path} disabled={props.busy}
              aria-current={props.listing?.path === path ? "location" : undefined} onClick={() => props.onLoad(path)}>
              <Star size={15} aria-hidden="true" /><span>{path}</span>
            </button>
            <button type="button" className="iconButton folderFavoriteRemove" title="Remove favorite" aria-label={`Remove favorite ${path}`}
              onClick={() => toggleFavorite(path)}><X size={15} aria-hidden="true" /></button>
          </li>)}</ul>
        </section>}
        {props.busy && <div className="folderEmpty">Loading...</div>}
        {!props.busy && props.listing?.dirs.length === 0 && <div className="folderEmpty">No folders</div>}
        {!props.busy && props.listing?.dirs.map((dir) => <button key={dir.path} className="folderRow" onClick={() => props.onLoad(dir.path)}>
          <FolderOpen size={15} />
          <span>{dir.name}</span>
        </button>)}
      </div>
    </div>
  </ModalBackdrop>;
}

function Login({ onLogin, themeButton }: { onLogin: (input: { label: string; url: string; token: string }) => Promise<void>; themeButton: React.ReactNode }) {
  const [label, setLabel] = useState("Local orbitd");
  const [url, setUrl] = useState("http://127.0.0.1:7777");
  const [token, setToken] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit() {
    setBusy(true);
    try {
      await onLogin({ label, url, token });
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }
  return <main className="login"><form onSubmit={(event) => { event.preventDefault(); void submit(); }}>
    <header><h1>Orbit</h1>{themeButton}</header>
    <input autoFocus placeholder="Name" value={label} onChange={(event) => setLabel(event.target.value)} />
    <input placeholder="orbitd URL" value={url} onChange={(event) => setUrl(event.target.value)} />
    <input type="password" autoComplete="off" placeholder="Bearer token" required value={token} onChange={(event) => setToken(event.target.value)} />
    {error && <div className="loginError">{error}</div>}
    <button className="primaryButton" disabled={busy || !url.trim() || !token.trim()}>{busy ? "Connecting..." : "Connect"}</button>
  </form></main>;
}

function ConnectionModal(props: {
  initial: OrbitConnection | null;
  onClose: () => void;
  onConnect: (input: { label: string; url: string; token: string }) => Promise<void>;
}) {
  const [label, setLabel] = useState(props.initial?.label ?? "");
  const [url, setUrl] = useState(props.initial?.url ?? "http://127.0.0.1:7777");
  const [token, setToken] = useState(props.initial?.token ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit() {
    setBusy(true);
    try {
      await props.onConnect({ label, url, token });
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  return <ModalBackdrop labelledBy="connection-modal-title" close={props.onClose} locked={busy}>
    <form className="sessionModal" onSubmit={(event) => { event.preventDefault(); void submit(); }}>
      <div className="modalTop">
        <strong id="connection-modal-title">{props.initial ? "Edit orbitd" : "Add orbitd"}</strong>
        <button type="button" title="Close" onClick={props.onClose}><X size={16} /></button>
      </div>
      <label className="fieldLabel">
        <span>Name</span>
        <input autoFocus placeholder="server name" value={label} onChange={(event) => setLabel(event.target.value)} />
      </label>
      <label className="fieldLabel">
        <span>URL</span>
        <input placeholder="http://host:7777" value={url} onChange={(event) => setUrl(event.target.value)} />
      </label>
      <label className="fieldLabel">
        <span>Token</span>
        <input type="password" autoComplete="off" placeholder="Bearer token" required value={token} onChange={(event) => setToken(event.target.value)} />
      </label>
      {error && <div className="folderError">{error}</div>}
      <div className="modalActions">
        <button type="button" onClick={props.onClose}>Cancel</button>
        <button className="primaryButton" disabled={busy || !url.trim() || !token.trim()}><PlugZap size={16} />{busy ? "Connecting..." : "Connect"}</button>
      </div>
    </form>
  </ModalBackdrop>;
}

function closeDisclosureOnEscape(event: React.KeyboardEvent<HTMLDetailsElement>) {
  if (event.key === "Escape" && event.currentTarget.open) {
    event.currentTarget.open = false;
    event.currentTarget.querySelector("summary")?.focus();
  }
}

function SessionPane(props: {
  onBack: () => void;
  onSessionChange: (session: Session) => void;
  onSessionFork: (session: Session, open: boolean) => void;
  session: ConnectedSession;
  reload: () => void;
}) {
  const [mode, setMode] = useState<"attach" | "logs">("attach");

  useEffect(() => {
    setMode("attach");
  }, [props.session.key]);

  const details = <>
    <dl className="sessionFacts">
      <div><dt>ID</dt><dd>{props.session.id}</dd></div>
      {props.session.pid != null && <div><dt>PID</dt><dd>{props.session.pid}</dd></div>}
    </dl>
  </>;

  if (props.session.mode === "web") return <div className="terminalBox codexSessionPane">
    <CodexChat key={`${props.session.key}:${props.session.codex_thread_id}`} session={props.session} onSessionChange={props.onSessionChange} onSessionFork={props.onSessionFork} onBack={props.onBack} sessionDetails={details} />
  </div>;

  return <div className="terminalBox cliSessionPane">
    <div className="terminalTop">
      <button type="button" className="detailBackButton" aria-label="Back to Sessions" onClick={props.onBack}><ChevronLeft size={20} /></button>
      <div className="sessionTitle">
        <strong title={props.session.name}>{props.session.name}</strong>
        <small title={`${props.session.connection.label} · ${props.session.cwd}`}>CLI · {props.session.connection.label} · {props.session.cwd}</small>
      </div>
      <button type="button" aria-pressed={mode === "logs"} onClick={() => setMode(mode === "logs" ? "attach" : "logs")}>
        {mode === "logs" ? <><TerminalIcon size={15} />Terminal</> : <><FileText size={15} />Logs</>}
      </button>
      <details className="sessionDetailsDisclosure" onKeyDown={closeDisclosureOnEscape}>
        <summary aria-label="Session details" title="Session details"><Info size={18} /></summary>
        <div className="sessionDetailsPopup">
          <p title={props.session.connection.url}>{props.session.connection.label} · <code>{props.session.cwd}</code></p>
          {details}
        </div>
      </details>
    </div>
    {mode === "attach" ? <Terminal session={props.session} reload={props.reload} /> : <SessionLogs session={props.session} />}
  </div>;
}

function SessionLogs({ session }: { session: ConnectedSession }) {
  const [lines, setLines] = useState<LogLine[]>([]);
  const [nextAfter, setNextAfter] = useState<number | null>(0);
  const [snapshotLastId, setSnapshotLastId] = useState<number | null>(null);
  const [hasMore, setHasMore] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);
  const terminalRef = useRef<XTermTerminal | null>(null);
  const fitAddonRef = useRef<FitAddon | null>(null);
  const [hasSelection, setHasSelection] = useState(false);

  async function loadPage(reset = false) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const after = reset ? 0 : nextAfter ?? 0;
      const params = new URLSearchParams({ after: String(after), limit: "200" });
      const until = reset ? null : snapshotLastId;
      if (until != null) params.set("until", String(until));
      const response = await api(`/api/v1/sessions/${encodeURIComponent(session.id)}/logs?${params.toString()}`, {}, session.connection) as LogsResponse;
      setLines((current) => reset ? response.lines : [...current, ...response.lines]);
      setNextAfter(response.next_after);
      setSnapshotLastId(response.snapshot_last_id);
      setHasMore(response.has_more);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    setLines([]);
    setNextAfter(0);
    setSnapshotLastId(null);
    setHasMore(true);
    setError("");
    void loadPage(true);
  }, [session.key]);

  useEffect(() => {
    if (!containerRef.current) return;

    const term = new XTermTerminal({
      disableStdin: true,
      cursorBlink: false,
      cursorStyle: 'block',
      fontSize: 13,
      fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
      theme: {
        background: '#101214',
        foreground: '#e8ecef'
      },
      scrollback: 10000
    });

    const fitAddon = new FitAddon();
    const webLinksAddon = new WebLinksAddon();

    term.loadAddon(fitAddon);
    term.loadAddon(webLinksAddon);
    term.open(containerRef.current);
    term.element?.setAttribute('tabindex', '-1');

    terminalRef.current = term;
    fitAddonRef.current = fitAddon;

    setTimeout(() => fitAddon.fit(), 0);

    const host = containerRef.current;
    const selection = term.onSelectionChange(() => setHasSelection(term.hasSelection()));
    const touchSelection = createTouchSelectionController(term, setHasSelection);
    const onTouchStart = (event: TouchEvent) => {
      const touch = event.touches[0];
      if (touch) touchSelection.handleTouchStart(touch);
    };
    const onTouchMove = (event: TouchEvent) => {
      const touch = event.touches[0];
      if (touch && touchSelection.handleTouchMove(touch)) event.preventDefault();
    };
    const onTouchEnd = (event: TouchEvent) => touchSelection.handleTouchEnd(event.changedTouches[0]);
    host.addEventListener("touchstart", onTouchStart, { passive: true });
    host.addEventListener("touchmove", onTouchMove, { passive: false });
    host.addEventListener("touchend", onTouchEnd, { passive: true });
    host.addEventListener("touchcancel", onTouchEnd, { passive: true });

    return () => {
      host.removeEventListener("touchstart", onTouchStart);
      host.removeEventListener("touchmove", onTouchMove);
      host.removeEventListener("touchend", onTouchEnd);
      host.removeEventListener("touchcancel", onTouchEnd);
      touchSelection.dispose();
      selection.dispose();
      term.dispose();
      terminalRef.current = null;
      fitAddonRef.current = null;
    };
  }, [session.key]);

  useEffect(() => {
    if (!terminalRef.current || lines.length === 0) return;

    const term = terminalRef.current;
    term.clear();

    const fullContent = lines.map((line) => {
      const decoded = decodeBytes(line.content);
      return decoded;
    }).join("");

    const outputLines = fullContent.split('\n');
    for (const line of outputLines) {
      term.writeln(line);
    }

    term.scrollToBottom();
  }, [lines]);

  return <div className="logPane">
    <div className="logBody logBodyStatic" ref={containerRef}></div>
    {hasSelection && <SelectionCopyButton
      className="terminalCopyButton"
      onCopy={() => terminalRef.current?.getSelection() ?? ""}
    />}
    <div className="logActions">
      {error && <span className="logError">{error}</span>}
      <span>{lines.length} chunks</span>
      <button disabled={busy || !hasMore} onClick={() => void loadPage()}>{busy ? "Loading..." : hasMore ? "More" : "End"}</button>
    </div>
  </div>;
}

// Alternate-screen applications own their history. Let xterm encode wheel input
// using the application's active mouse protocol instead of moving its empty buffer.
function scrollTerminal(term: XTermTerminal, lines: number, point?: { clientX: number; clientY: number }) {
  if (term.buffer.active.type !== "alternate") {
    term.scrollLines(lines);
    return;
  }
  const screen = term.element?.querySelector(".xterm-screen");
  if (!screen) return;
  const rect = screen.getBoundingClientRect();
  for (let i = 0; i < Math.min(50, Math.abs(lines)); i++) {
    screen.dispatchEvent(new WheelEvent("wheel", {
      bubbles: true,
      cancelable: true,
      deltaMode: WheelEvent.DOM_DELTA_LINE,
      deltaY: Math.sign(lines),
      clientX: Math.max(rect.left + 1, Math.min(rect.right - 1, point?.clientX ?? rect.left + rect.width / 2)),
      clientY: Math.max(rect.top + 1, Math.min(rect.bottom - 1, point?.clientY ?? rect.top + rect.height / 2))
    }));
  }
}

function Terminal({ session, reload }: { session: ConnectedSession; reload: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const termRef = useRef<XTermTerminal | null>(null);
  const autoFollowRef = useRef(true);
  const sendInputRef = useRef<(data: string) => void>(() => {});
  const scrollbarDragOffsetRef = useRef(0);
  const [modifiers, setModifiers] = useState<Record<TerminalModifier, boolean>>({
    shift: false,
    ctrl: false,
    cmd: false,
    alt: false
  });
  const modifiersRef = useRef(modifiers);
  const [scrollInfo, setScrollInfo] = useState({ top: 1, size: 1, scrollable: false, application: false });
  const [hasSelection, setHasSelection] = useState(false);

  useEffect(() => { modifiersRef.current = modifiers; }, [modifiers]);

  function updateScrollInfo(term: XTermTerminal) {
    const totalRows = term.buffer.active.baseY + term.rows;
    const scrollable = term.buffer.active.baseY > 0;
    const top = scrollable ? term.buffer.active.viewportY / term.buffer.active.baseY : 1;
    const size = scrollable ? Math.max(0.12, Math.min(1, term.rows / totalRows)) : 1;
    setScrollInfo({ top: Math.max(0, Math.min(1, top)), size, scrollable, application: term.buffer.active.type === "alternate" });
  }

  function scrollApplication(lines: number) {
    const term = termRef.current;
    if (term) scrollTerminal(term, lines);
  }

  function scrollToRatio(clientY: number, target: HTMLElement, dragOffset: number) {
    const term = termRef.current;
    if (!term) return;
    const rect = target.getBoundingClientRect();
    const thumbHeight = rect.height * scrollInfo.size;
    const travel = Math.max(0, rect.height - thumbHeight);
    const thumbTop = Math.max(0, Math.min(travel, clientY - rect.top - dragOffset));
    const ratio = travel > 0 ? thumbTop / travel : 1;
    const maxLine = term.buffer.active.baseY;
    const targetLine = Math.round(maxLine * ratio);
    term.scrollToLine(targetLine);
    autoFollowRef.current = maxLine - targetLine <= 1;
    updateScrollInfo(term);
  }

  function startScrollbarDrag(event: React.PointerEvent<HTMLDivElement>) {
    if (!scrollInfo.scrollable) return;
    const track = event.currentTarget;
    const thumb = track.firstElementChild as HTMLElement | null;
    const thumbRect = thumb?.getBoundingClientRect();
    scrollbarDragOffsetRef.current = event.target === thumb && thumbRect
      ? event.clientY - thumbRect.top
      : (thumbRect?.height ?? 0) / 2;
    track.setPointerCapture(event.pointerId);
    scrollToRatio(event.clientY, track, scrollbarDragOffsetRef.current);
    event.preventDefault();
  }

  function moveScrollbarDrag(event: React.PointerEvent<HTMLDivElement>) {
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
    scrollToRatio(event.clientY, event.currentTarget, scrollbarDragOffsetRef.current);
    event.preventDefault();
  }

  useEffect(() => {
    if (!ref.current) return;
    const host = ref.current;
    const coarsePointer = isCoarsePointer();
    const term = new XTermTerminal({
      cursorBlink: !coarsePointer,
      fontFamily: "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace",
      fontSize: 14,
      convertEol: false,
      scrollback: 10000,
    });
    termRef.current = term;
    const fit = new FitAddon();
    term.loadAddon(fit);
    term.open(host);
    fit.fit();
    term.focus();

    term.attachCustomKeyEventHandler((event) => {
      if (event.type !== "keydown") return true;
      const mods = modifiersRef.current;
      if (mods.ctrl && !event.ctrlKey && event.key.length === 1) {
        const lower = event.key.toLowerCase();
        const code = lower.charCodeAt(0);
        if (code >= 97 && code <= 122) {
          sendInputRef.current(String.fromCharCode(code - 96));
          setModifiers((prev) => ({ ...prev, ctrl: false }));
          return false;
        }
      }
      return true;
    });

    const protocol = location.protocol === "https:" ? "wss" : "ws";
    const attachUrl = `${protocol}://${location.host}/api/v1/sessions/${encodeURIComponent(session.id)}/attach?orbitd=${encodeURIComponent(session.connection.url)}`;
    let ws: WebSocket | null = null;
    let disposed = false;
    let reconnectTimer: number | undefined;
    let reconnectDelay = 1000;
    autoFollowRef.current = true;
    let userScrollIntent = false;
    let userScrollTimer: number | undefined;

    const send = (payload: unknown) => {
      if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify(payload));
    };
    sendInputRef.current = (data: string) => send({ type: "stdin", data: encodeBytes(data) });
    const sendDetach = () => {
      send({ type: "detach" });
    };
    const sendResize = () => send({ type: "resize", cols: term.cols, rows: term.rows });
    const resize = () => {
      fit.fit();
      if (autoFollowRef.current) term.scrollToBottom();
      sendResize();
      updateScrollInfo(term);
    };
    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(host);

    const isAtBottom = () => term.buffer.active.baseY - term.buffer.active.viewportY <= 1;
    const followBottom = () => {
      if (autoFollowRef.current) {
        requestAnimationFrame(() => {
          term.scrollToBottom();
          updateScrollInfo(term);
        });
      }
    };
    const scroll = term.onScroll((viewportY) => {
      updateScrollInfo(term);
      const atBottom = term.buffer.active.baseY - viewportY <= 1;
      autoFollowRef.current = atBottom;
    });
    const markUserScroll = (event: Event) => {
      userScrollIntent = true;
      if (event instanceof WheelEvent && event.deltaY < 0) autoFollowRef.current = false;
      window.clearTimeout(userScrollTimer);
      userScrollTimer = window.setTimeout(() => { userScrollIntent = false; }, 800);
    };
    const selectionChange = term.onSelectionChange(() => setHasSelection(term.hasSelection()));
    const touchSelection = createTouchSelectionController(term, setHasSelection);
    let touchLastY = 0;
    let touchScrollRemainder = 0;
    const onTerminalTouchStart = (event: TouchEvent) => {
      touchLastY = event.touches[0]?.clientY ?? 0;
      touchScrollRemainder = 0;
      markUserScroll(event);
      const touch = event.touches[0];
      if (touch) touchSelection.handleTouchStart(touch);
    };
    const onTerminalTouchEnd = (event: TouchEvent) => touchSelection.handleTouchEnd(event.changedTouches[0]);
    const onTerminalTouchMove = (event: TouchEvent) => {
      const touch = event.touches[0];
      if (touch && touchSelection.handleTouchMove(touch)) {
        event.preventDefault();
        return;
      }
      const currentY = touch?.clientY ?? touchLastY;
      const delta = touchLastY - currentY;
      if (Math.abs(delta) < 1) return;

      event.preventDefault();
      userScrollIntent = true;
      touchLastY = currentY;

      const rowHeight = host.clientHeight > 0 && term.rows > 0 ? host.clientHeight / term.rows : 16;
      touchScrollRemainder += delta / Math.max(1, rowHeight);
      const lines = Math.trunc(touchScrollRemainder);
      if (lines !== 0) {
        scrollTerminal(term, lines, touch);
        touchScrollRemainder -= lines;
        if (!isAtBottom()) autoFollowRef.current = false;
        updateScrollInfo(term);
      }
      window.clearTimeout(userScrollTimer);
      userScrollTimer = window.setTimeout(() => { userScrollIntent = false; }, 800);
    };
    host.addEventListener("wheel", markUserScroll, { passive: true });
    host.addEventListener("touchstart", onTerminalTouchStart, { passive: true });
    host.addEventListener("touchmove", onTerminalTouchMove, { passive: false });
    host.addEventListener("touchend", onTerminalTouchEnd, { passive: true });
    host.addEventListener("touchcancel", onTerminalTouchEnd, { passive: true });
    host.addEventListener("pointerdown", markUserScroll, { passive: true });
    const input = term.onData((data) => {
      if (isDetachInput(data)) {
        sendDetach();
        ws?.close();
        return;
      }
      sendInputRef.current(data);
    });
    const binaryInput = term.onBinary((data) => send({ type: "stdin", data: btoa(data) }));

    const connect = () => {
      if (disposed) return;
      ws = orbitWebSocket(attachUrl, session.connection.token);
      ws.addEventListener("open", () => {
        reconnectDelay = 1000;
        sendResize();
        term.write("\x1b[2J\x1b[H", followBottom);
      });
      ws.addEventListener("message", async (event) => {
        try {
          const msg = JSON.parse(await websocketText(event.data));
          if (msg.type === "stdout") {
            const wasAtBottom = isAtBottom();
            if (wasAtBottom) autoFollowRef.current = true;
            term.write(decodeBytes(msg.data), () => {
              if (autoFollowRef.current) followBottom();
              updateScrollInfo(term);
            });
          }
          if (msg.type === "exit") void reload();
          if (msg.type === "error") term.write(`\r\n[${msg.code}] ${msg.message}\r\n`);
        } catch {
          term.write("\r\n[bad websocket message]\r\n");
        }
      });
      ws.addEventListener("error", () => {
        if (!disposed) term.write("\r\n[attach failed]\r\n");
      });
      ws.addEventListener("close", () => {
        if (disposed) return;
        term.write("\r\n[detached, retrying attach]\r\n", () => term.scrollToBottom());
        void reload();
        window.clearTimeout(reconnectTimer);
        reconnectTimer = window.setTimeout(connect, reconnectDelay);
        reconnectDelay = Math.min(reconnectDelay * 2, 5000);
      });
    };
    connect();

    return () => {
      disposed = true;
      host.removeEventListener("wheel", markUserScroll);
      host.removeEventListener("touchstart", onTerminalTouchStart);
      host.removeEventListener("touchmove", onTerminalTouchMove);
      host.removeEventListener("touchend", onTerminalTouchEnd);
      host.removeEventListener("touchcancel", onTerminalTouchEnd);
      host.removeEventListener("pointerdown", markUserScroll);
      resizeObserver.disconnect();
      window.clearTimeout(userScrollTimer);
      window.clearTimeout(reconnectTimer);
      input.dispose();
      binaryInput.dispose();
      scroll.dispose();
      selectionChange.dispose();
      touchSelection.dispose();
      sendInputRef.current = () => {};
      sendDetach();
      ws?.close();
      term.dispose();
      termRef.current = null;
    };
  }, [session.id]);

  function toggleModifier(modifier: TerminalModifier) {
    setModifiers((current) => ({ ...current, [modifier]: !current[modifier] }));
    termRef.current?.focus();
  }

  function arrowSequence(direction: "left" | "up" | "down" | "right") {
    const code = {
      up: "A",
      down: "B",
      right: "C",
      left: "D"
    }[direction];
    const modifierValue = 1
      + (modifiers.shift ? 1 : 0)
      + (modifiers.alt ? 2 : 0)
      + (modifiers.ctrl ? 4 : 0)
      + (modifiers.cmd ? 8 : 0);
    return modifierValue === 1 ? `\x1b[${code}` : `\x1b[1;${modifierValue}${code}`;
  }

  function sendShortcut(key: "esc" | "tab" | "left" | "up" | "down" | "right") {
    const data = key === "esc"
      ? "\x1b"
      : key === "tab"
        ? `${modifiers.alt || modifiers.cmd ? "\x1b" : ""}${modifiers.shift ? "\x1b[Z" : "\t"}`
        : arrowSequence(key);
    sendInputRef.current(data);
    termRef.current?.focus();
  }

  return <div className="xtermShell">
    <div className="xtermSurface">
      <div className="xtermHost" ref={ref} />
      {scrollInfo.application ? <div
        className="terminalAppScroll"
        role="group"
        aria-label="Application scroll controls"
        onWheel={(event) => {
          if (!event.deltaY) return;
          scrollApplication(Math.sign(event.deltaY) * 3);
          event.preventDefault();
        }}
      >
        <button type="button" aria-label="Scroll application up" title="Scroll up" onClick={() => scrollApplication(-3)}><ChevronUp size={16} /></button>
        <button type="button" aria-label="Scroll application down" title="Scroll down" onClick={() => scrollApplication(3)}><ChevronDown size={16} /></button>
      </div> : <div
        className={`terminalScrollbar${scrollInfo.scrollable ? "" : " disabled"}`}
        role="scrollbar"
        aria-label="Terminal scrollback"
        aria-orientation="vertical"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(scrollInfo.top * 100)}
        onPointerDown={startScrollbarDrag}
        onPointerMove={moveScrollbarDrag}
      >
        <div
          className="terminalScrollbarThumb"
          style={{
            height: `${scrollInfo.size * 100}%`,
            top: `${scrollInfo.top * (1 - scrollInfo.size) * 100}%`
          }}
        />
      </div>}
      {hasSelection && <SelectionCopyButton
        className="terminalCopyButton"
        onCopy={() => termRef.current?.getSelection() ?? ""}
      />}
    </div>
    <div className="terminalKeyBar" aria-label="Terminal shortcut keys">
      <button type="button" onClick={() => sendShortcut("esc")}>Esc</button>
      <button type="button" onClick={() => sendShortcut("tab")}>Tab</button>
      <button type="button" className={modifiers.shift ? "activeKey" : ""} onClick={() => toggleModifier("shift")}>Shift</button>
      <button type="button" className={modifiers.ctrl ? "activeKey" : ""} onClick={() => toggleModifier("ctrl")}>Ctrl</button>
      <button type="button" className={modifiers.cmd ? "activeKey" : ""} onClick={() => toggleModifier("cmd")}>Cmd</button>
      <button type="button" className={modifiers.alt ? "activeKey" : ""} onClick={() => toggleModifier("alt")}>Alt</button>
      <button type="button" onClick={() => sendShortcut("left")}><ChevronLeft size={16} /></button>
      <button type="button" onClick={() => sendShortcut("up")}><ChevronUp size={16} /></button>
      <button type="button" onClick={() => sendShortcut("down")}><ChevronDown size={16} /></button>
      <button type="button" onClick={() => sendShortcut("right")}><ChevronRight size={16} /></button>
    </div>
  </div>;
}

registerServiceWorker();
createRoot(document.getElementById("root")!).render(<App />);
