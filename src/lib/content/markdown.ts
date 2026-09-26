import type { Element, ElementContent, Root, RootContent } from "hast";
import { toString } from "hast-util-to-string";
import { defaultSchema, type Schema } from "hast-util-sanitize";
import GithubSlugger from "github-slugger";
import rehypeSanitize from "rehype-sanitize";
import remarkGfm from "remark-gfm";
import remarkParse from "remark-parse";
import remarkRehype from "remark-rehype";
import { unified } from "unified";
import { visit } from "unist-util-visit";
import { VFile } from "vfile";

import { resolveHref, type LinkContext, type LinkKind } from "@/lib/content/links";
import type { Heading } from "@/lib/content/types";

export interface MarkdownContext extends LinkContext {
  /** The page title. A first `# heading` with the same text is dropped, because the page shows its title itself. */
  title: string;
}

export interface Processed {
  tree: Root;
  headings: Heading[];
  /** Addresses in the text that lead nowhere, for a build warning. */
  broken: string[];
}

export const CALLOUTS = { note: "Note", tip: "Tip", important: "Important", warning: "Warning", caution: "Caution" } as const;
export type CalloutKind = keyof typeof CALLOUTS;

const schema: Schema = {
  ...defaultSchema,
  attributes: {
    ...defaultSchema.attributes,
    code: [...(defaultSchema.attributes?.code ?? []), "data-meta"],
  },
};

const isElement = (node: RootContent | ElementContent | undefined, name?: string): node is Element => node?.type === "element" && (!name || node.tagName === name);
const blank = (node: ElementContent): boolean => node.type === "text" && node.value.trim() === "";

/** Keeps the fence's meta string (the part after the language) where the sanitizer lets it through. */
function rehypeMeta() {
  return (tree: Root) => {
    visit(tree, "element", (node) => {
      if (node.tagName !== "code") return;
      const meta = (node.data as { meta?: string } | undefined)?.meta;
      if (meta) node.properties["data-meta"] = meta;
    });
  };
}

/** `> [!NOTE]` style blockquotes become callouts. Anything else stays a blockquote. */
function rehypeCallouts() {
  return (tree: Root) => {
    visit(tree, "element", (node) => {
      if (node.tagName !== "blockquote") return;
      const first = node.children.find((child) => !blank(child));
      if (!isElement(first, "p")) return;
      const lead = first.children[0];
      if (lead?.type !== "text") return;
      const match = /^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\][ \t]*([^\n]*)\n?/i.exec(lead.value);
      if (!match) return;
      const kind = (match[1] as string).toLowerCase() as CalloutKind;
      const custom = (match[2] as string).trim();
      lead.value = lead.value.slice(match[0].length);
      if (!lead.value) first.children.shift();
      const rest = node.children.filter((child) => !(child === first && first.children.length === 0));
      node.tagName = "div";
      node.properties = { className: ["callout"], "data-callout": kind };
      node.children = [{ type: "element", tagName: "p", properties: { className: ["callout-title"] }, children: [{ type: "text", value: custom || CALLOUTS[kind] }] }, ...rest];
    });
  };
}

const TAB = /(?:^|\s)tab=(?:"([^"]*)"|'([^']*)'|(\S+))/;

/** Neighbouring code blocks with a `tab="Name"` meta become one tab group. */
function rehypeTabs() {
  return (tree: Root) => {
    visit(tree, (parent) => {
      if (parent.type !== "root" && parent.type !== "element") return;
      if (parent.type === "element" && parent.properties["data-tabs"] !== undefined) return;
      const children = parent.children as ElementContent[];
      const out: ElementContent[] = [];
      let group: { label: string; pre: Element }[] = [];
      const flush = () => {
        if (group.length === 0) return;
        out.push({ type: "element", tagName: "div", properties: { "data-tabs": "", "data-tab-labels": JSON.stringify(group.map((item) => item.label)) }, children: group.map((item) => item.pre) });
        group = [];
      };
      const label = (node: ElementContent): string | null => {
        if (!isElement(node, "pre")) return null;
        const code = node.children.find((child) => isElement(child, "code")) as Element | undefined;
        const meta = typeof code?.properties["data-meta"] === "string" ? (code.properties["data-meta"] as string) : "";
        const match = TAB.exec(meta);
        return match ? (match[1] ?? match[2] ?? match[3] ?? "").slice(0, 40) : null;
      };
      let changed = false;
      for (let index = 0; index < children.length; index += 1) {
        const child = children[index] as ElementContent;
        const name = label(child);
        if (name !== null) { group.push({ label: name, pre: child as Element }); changed = true; continue; }
        if (group.length && blank(child) && label(children[index + 1] as ElementContent) !== null) continue;
        flush();
        out.push(child);
      }
      flush();
      if (changed) parent.children = out as typeof parent.children;
    });
  };
}

/** Resolves relative links and images, marks outside links, and collects addresses that lead nowhere. */
function rehypeLinks(context: LinkContext, broken: string[]) {
  const note = (href: string, kind: LinkKind) => { if (kind === "broken" && !broken.includes(href)) broken.push(href); };
  return (tree: Root) => {
    visit(tree, "element", (node) => {
      if (node.tagName === "a" && typeof node.properties.href === "string") {
        const result = resolveHref(node.properties.href, context);
        note(node.properties.href, result.kind);
        node.properties.href = result.href;
        if (result.kind === "external" && /^https?:/i.test(result.href)) { node.properties.target = "_blank"; node.properties.rel = ["noopener", "noreferrer"]; }
      } else if (node.tagName === "img" && typeof node.properties.src === "string") {
        const result = resolveHref(node.properties.src, context);
        note(node.properties.src, result.kind);
        node.properties.src = result.kind === "unsafe" ? "" : result.href;
        node.properties.loading = "lazy";
        node.properties.decoding = "async";
      }
    });
  };
}

/**
 * A paragraph that holds only an image with a title becomes a figure, and the title becomes the caption. A paragraph
 * that holds two or more images and nothing else becomes a gallery: the images sit side by side and stack on a phone.
 */
function rehypeFigures() {
  const figure = (image: Element, wrapper?: Element): Element => {
    const caption = typeof image.properties.title === "string" ? image.properties.title : "";
    delete image.properties.title;
    const children: ElementContent[] = [wrapper ?? image];
    if (caption) children.push({ type: "element", tagName: "figcaption", properties: {}, children: [{ type: "text", value: caption }] });
    return { type: "element", tagName: "figure", properties: {}, children };
  };
  const imageOf = (node: ElementContent): Element | undefined => {
    const el = node as { type: string; tagName?: string; children?: ElementContent[] };
    if (el.type !== "element") return undefined;
    if (el.tagName === "img") return node as Element;
    const inner = el.tagName === "a" ? (el.children ?? []).filter((child) => !blank(child)) : [];
    return inner.length === 1 && isElement(inner[0], "img") ? (inner[0] as Element) : undefined;
  };
  return (tree: Root) => {
    visit(tree, "element", (node, index, parent) => {
      if (node.tagName !== "p" || !parent || index === undefined) return;
      const content = node.children.filter((child) => !blank(child) && !(isElement(child, "br")));
      const images = content.map(imageOf);
      if (content.length >= 2 && images.every(Boolean)) {
        parent.children[index] = { type: "element", tagName: "div", properties: { className: ["gallery"] }, children: content.map((child, at) => figure(images[at] as Element, child as Element)) };
        return;
      }
      const image = content.length === 1 ? images[0] : undefined;
      if (!image || typeof image.properties.title !== "string" || !image.properties.title) return;
      parent.children[index] = figure(image, content[0] as Element);
    });
  };
}

/** Gives headings unique ids (GitHub style) and lists them. Drops a first heading that repeats the page title. */
function rehypeHeadings(title: string, headings: Heading[]) {
  return (tree: Root) => {
    const first = tree.children.find((child) => !(child.type === "text" && child.value.trim() === "") && child.type !== "comment");
    if (isElement(first, "h1") && toString(first).trim().toLowerCase() === title.trim().toLowerCase()) tree.children = tree.children.filter((child) => child !== first);
    const slugger = new GithubSlugger();
    visit(tree, "element", (node) => {
      const depth = /^h([1-6])$/.exec(node.tagName)?.[1];
      if (!depth) return;
      const text = toString(node).trim();
      const id = slugger.slug(text) || "section";
      node.properties.id = id;
      headings.push({ depth: Number(depth), text, id });
    });
  };
}

/**
 * Markdown to a safe HTML tree. Raw HTML in the source is dropped, the result goes through a sanitizer, and only then
 * do Folio's own transforms add callouts, tabs, ids and resolved links, so the output is a fixed set of elements.
 */
export async function processMarkdown(markdown: string, context: MarkdownContext): Promise<Processed> {
  const headings: Heading[] = [];
  const broken: string[] = [];
  const processor = unified()
    .use(remarkParse)
    .use(remarkGfm)
    .use(remarkRehype, { allowDangerousHtml: false })
    .use(rehypeMeta)
    .use(rehypeSanitize, schema)
    .use(rehypeCallouts)
    .use(rehypeTabs)
    .use(rehypeLinks, context, broken)
    .use(rehypeFigures)
    .use(rehypeHeadings, context.title, headings);
  const file = new VFile({ value: markdown });
  const tree = (await processor.run(processor.parse(file), file)) as Root;
  return { tree, headings, broken };
}

/** Plain text of a node for search, without the callout title. */
export function plainText(node: Root | Element): string {
  return toString(node).replace(/\s+/g, " ").trim();
}

/** Splits a processed page into search chunks: the intro, then one chunk per heading with the text under it. */
export function chunkTree(tree: Root): { heading: Heading | null; text: string }[] {
  const chunks: { heading: Heading | null; text: string }[] = [{ heading: null, text: "" }];
  for (const child of tree.children) {
    if (child.type !== "element") continue;
    if (/^h[1-6]$/.test(child.tagName) && typeof child.properties.id === "string") {
      chunks.push({ heading: { depth: Number(child.tagName[1]), text: toString(child).trim(), id: child.properties.id }, text: "" });
      continue;
    }
    const last = chunks[chunks.length - 1] as { text: string };
    const isCallout = child.tagName === "div" && Boolean(child.properties["data-callout"]);
    const text = isCallout
      ? plainText({ ...child, children: child.children.filter((item) => !(isElement(item, "p") && (item.properties.className as string[] | undefined)?.includes("callout-title"))) })
      : plainText(child);
    if (text) last.text = last.text ? `${last.text} ${text}` : text;
  }
  return chunks;
}
