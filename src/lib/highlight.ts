import { createHighlighterCore, type HighlighterCore } from "shiki/core";
import { createCssVariablesTheme } from "shiki/core";
import { createJavaScriptRegexEngine } from "shiki/engine/javascript";

export type HighlightedLine = Array<{ content: string; color?: string; fontStyle?: number }>;

// Only these grammars are bundled, so the production image stays small. Aliases (sh, yml, ts, ...) come with each grammar.
const LOADERS: Record<string, () => Promise<unknown>> = {
  bash: () => import("@shikijs/langs/bash"), shellscript: () => import("@shikijs/langs/shellscript"), powershell: () => import("@shikijs/langs/powershell"),
  json: () => import("@shikijs/langs/json"), jsonc: () => import("@shikijs/langs/jsonc"), yaml: () => import("@shikijs/langs/yaml"), toml: () => import("@shikijs/langs/toml"), ini: () => import("@shikijs/langs/ini"),
  javascript: () => import("@shikijs/langs/javascript"), typescript: () => import("@shikijs/langs/typescript"), jsx: () => import("@shikijs/langs/jsx"), tsx: () => import("@shikijs/langs/tsx"),
  css: () => import("@shikijs/langs/css"), scss: () => import("@shikijs/langs/scss"), html: () => import("@shikijs/langs/html"), xml: () => import("@shikijs/langs/xml"),
  markdown: () => import("@shikijs/langs/markdown"), mdx: () => import("@shikijs/langs/mdx"), diff: () => import("@shikijs/langs/diff"),
  docker: () => import("@shikijs/langs/docker"), nginx: () => import("@shikijs/langs/nginx"), sql: () => import("@shikijs/langs/sql"), http: () => import("@shikijs/langs/http"), graphql: () => import("@shikijs/langs/graphql"),
  python: () => import("@shikijs/langs/python"), go: () => import("@shikijs/langs/go"), rust: () => import("@shikijs/langs/rust"), java: () => import("@shikijs/langs/java"), kotlin: () => import("@shikijs/langs/kotlin"),
  php: () => import("@shikijs/langs/php"), ruby: () => import("@shikijs/langs/ruby"), c: () => import("@shikijs/langs/c"), cpp: () => import("@shikijs/langs/cpp"), csharp: () => import("@shikijs/langs/csharp"), swift: () => import("@shikijs/langs/swift"),
  makefile: () => import("@shikijs/langs/makefile"), properties: () => import("@shikijs/langs/properties"),
};

/** Fence names people write, mapped to the grammar's name. */
const ALIASES: Record<string, string> = {
  sh: "bash", shell: "bash", zsh: "bash", console: "bash", terminal: "bash", ps1: "powershell", yml: "yaml", js: "javascript", mjs: "javascript", cjs: "javascript",
  ts: "typescript", md: "markdown", dockerfile: "docker", py: "python", rs: "rust", rb: "ruby", cs: "csharp", "c++": "cpp", kt: "kotlin", env: "properties", dotenv: "properties",
  conf: "nginx", make: "makefile", gql: "graphql", htm: "html", svg: "xml", vue: "html", text: "plaintext", txt: "plaintext", plain: "plaintext",
};

// Token colours are CSS variables (--shiki-token-*) that globals.css derives from the active theme and accent,
// so one render fits both themes and every section colour.
const theme = createCssVariablesTheme({ name: "folio", variablePrefix: "--shiki-", variableDefaults: {}, fontStyle: true });

const globalShiki = globalThis as unknown as { folioShiki?: Promise<HighlighterCore>; folioLangs?: Set<string> };

const highlighter = (): Promise<HighlighterCore> => (globalShiki.folioShiki ??= createHighlighterCore({ themes: [theme], langs: [], engine: createJavaScriptRegexEngine() }));

export const languageName = (fence: string | undefined): string => {
  const name = (fence ?? "").toLowerCase();
  return ALIASES[name] ?? name;
};

/** Highlights code into lines of coloured tokens. Unknown languages and very long code come back as plain lines. */
export async function highlightLines(content: string, fence: string | undefined, maxLength = 40_000): Promise<HighlightedLine[]> {
  const lang = languageName(fence);
  const plain = () => content.split("\n").map((line): HighlightedLine => [{ content: line }]);
  const load = LOADERS[lang];
  if (content.length > maxLength || !load) return plain();
  try {
    const shiki = await highlighter();
    const loaded = (globalShiki.folioLangs ??= new Set());
    if (!loaded.has(lang)) {
      const grammar = (await load()) as { default: Parameters<HighlighterCore["loadLanguage"]>[0] };
      await shiki.loadLanguage(grammar.default);
      loaded.add(lang);
    }
    const { tokens } = shiki.codeToTokens(content, { lang, theme: "folio" });
    return tokens.map((line) => line.map((token) => ({ content: token.content, color: token.color, fontStyle: token.fontStyle })));
  } catch {
    return plain();
  }
}

/** The language names the writing guide lists. */
export const HIGHLIGHT_LANGUAGES = Object.keys(LOADERS).sort();

/** Parsed code fence meta: `title="app.ts" {1,3-5} showLineNumbers tab="npm"`. */
export interface FenceMeta { title: string | null; highlight: Set<number>; lineNumbers: boolean; tab: string | null }

export function parseFenceMeta(meta: string | undefined): FenceMeta {
  const out: FenceMeta = { title: null, highlight: new Set(), lineNumbers: false, tab: null };
  if (!meta) return out;
  const pick = (name: string): string | null => {
    const match = new RegExp(`(?:^|\\s)${name}=(?:"([^"]*)"|'([^']*)'|(\\S+))`).exec(meta);
    return match ? (match[1] ?? match[2] ?? match[3] ?? "") : null;
  };
  out.title = pick("title");
  out.tab = pick("tab");
  out.lineNumbers = /(?:^|\s)(?:showLineNumbers|lineNumbers)(?:\s|$)/.test(meta);
  const ranges = /\{([\d,\s-]+)\}/.exec(meta)?.[1];
  for (const part of (ranges ?? "").split(",")) {
    const [from, to] = part.trim().split("-").map((value) => Number(value));
    if (!from || from < 1) continue;
    for (let line = from; line <= Math.min(to ?? from, from + 500); line += 1) out.highlight.add(line);
  }
  return out;
}
