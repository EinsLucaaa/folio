import type { SearchChunk, SearchIndex } from "@/lib/content/types";

export interface SearchHit {
  path: string;
  title: string;
  section: string;
  /** The heading the match is under, or empty for the page intro. */
  heading: string;
  anchor: string;
  snippet: { text: string; marks: [number, number][] };
  score: number;
}

export function normalize(value: string): string {
  return value.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase();
}

const lowered = new WeakMap<SearchChunk, string>();
const lowerText = (chunk: SearchChunk): string => {
  let value = lowered.get(chunk);
  if (value === undefined) { value = normalize(chunk.x); lowered.set(chunk, value); }
  return value;
};

const wordStart = (haystack: string, token: string): boolean => {
  let at = haystack.indexOf(token);
  while (at !== -1) {
    if (at === 0 || !/[\p{L}\p{N}]/u.test(haystack[at - 1] as string)) return true;
    at = haystack.indexOf(token, at + 1);
  }
  return false;
};

function snippetFor(text: string, tokens: string[]): SearchHit["snippet"] {
  const flat = normalize(text);
  let first = -1;
  for (const token of tokens) {
    const at = flat.indexOf(token);
    if (at !== -1 && (first === -1 || at < first)) first = at;
  }
  const start = first <= 40 ? 0 : first - 40;
  let slice = text.slice(start, start + 150);
  const cut = start > 0 ? "…" : "";
  const tail = start + 150 < text.length ? "…" : "";
  if (start > 0) { const space = slice.indexOf(" "); if (space > -1 && space < 15) slice = slice.slice(space + 1); }
  const lowerSlice = normalize(slice);
  const marks: [number, number][] = [];
  for (const token of tokens) {
    let at = lowerSlice.indexOf(token);
    while (at !== -1 && marks.length < 12) { marks.push([at + cut.length, at + cut.length + token.length]); at = lowerSlice.indexOf(token, at + token.length); }
  }
  marks.sort((a, b) => a[0] - b[0]);
  const merged: [number, number][] = [];
  for (const mark of marks) { const last = merged[merged.length - 1]; if (last && mark[0] <= last[1]) last[1] = Math.max(last[1], mark[1]); else merged.push([...mark]); }
  return { text: `${cut}${slice.trim()}${tail}`, marks: merged };
}

/**
 * Full-text search over the index Folio builds at sync time. Every word of the query must appear in a chunk (its
 * text, its heading, the page title or the section name). Titles and headings weigh more than body text, and the
 * best chunk of each page is shown with a snippet. Runs in the browser, on a few hundred kilobytes.
 */
export function searchIndex(index: SearchIndex, query: string, limit = 10): SearchHit[] {
  const tokens = [...new Set(normalize(query).split(/[^\p{L}\p{N}_.#+-]+/u).filter(Boolean))];
  if (tokens.length === 0) return [];
  const best = new Map<string, { chunk: SearchChunk; score: number }[]>();
  for (const chunk of index.chunks) {
    const page = index.pages[chunk.p];
    if (!page) continue;
    const title = normalize(page.t);
    const section = normalize(page.s);
    const heading = normalize(chunk.h);
    const text = lowerText(chunk);
    let score = 0;
    let ok = true;
    for (const token of tokens) {
      let part = 0;
      if (title === token) part += 80;
      else if (wordStart(title, token)) part += 50;
      else if (title.includes(token)) part += 30;
      if (heading) part += wordStart(heading, token) ? 30 : heading.includes(token) ? 18 : 0;
      if (section.includes(token)) part += 4;
      if (text.includes(token)) part += wordStart(text, token) ? 12 : 8;
      if (part === 0) { ok = false; break; }
      score += part;
    }
    if (!ok) continue;
    // A page's own intro chunk carries the title match, other chunks of a page whose title matches would repeat it.
    if (chunk.h === "" && !text.includes(tokens[0] as string) && score > 0) score += 2;
    const list = best.get(chunk.p) ?? [];
    list.push({ chunk, score });
    best.set(chunk.p, list);
  }
  const hits: SearchHit[] = [];
  for (const [path, list] of best) {
    list.sort((a, b) => b.score - a.score);
    const page = index.pages[path] as SearchIndex["pages"][string];
    const picks = [list[0] as (typeof list)[number]];
    const second = list.find((item, at) => at > 0 && item.chunk.h && normalize(item.chunk.h).includes(tokens[0] as string));
    if (second && second.chunk !== picks[0]?.chunk) picks.push(second);
    picks.forEach((pick, at) => {
      const body = pick.chunk.x || page.d;
      hits.push({ path, title: page.t, section: page.s, heading: pick.chunk.h, anchor: pick.chunk.a, snippet: snippetFor(body, tokens), score: pick.score - at * 15 });
    });
  }
  return hits.sort((a, b) => b.score - a.score || a.title.localeCompare(b.title)).slice(0, limit);
}
