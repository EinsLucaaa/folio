import type { Element, Root } from "hast";
import { toString } from "hast-util-to-string";
import { toJsxRuntime } from "hast-util-to-jsx-runtime";
import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { Fragment, jsx, jsxs } from "react/jsx-runtime";

import { Callout } from "@/components/prose/callout";
import { CodeBlock } from "@/components/prose/code-block";
import { CodeTabs } from "@/components/prose/tabs";
import { CALLOUTS, processMarkdown, type CalloutKind, type Processed } from "@/lib/content/markdown";
import type { PageEntry, Snapshot } from "@/lib/content/types";
import { bodyOf } from "@/lib/sync/store";

type Cache = Map<string, Processed>;
const globalCache = globalThis as unknown as { folioRendered?: Cache };
const MAX_CACHED = 300;

/** The processed page, kept per snapshot so a page is parsed once, not on every request. */
export async function processPage(snapshot: Snapshot, page: PageEntry): Promise<Processed> {
  const cache = (globalCache.folioRendered ??= new Map());
  const key = `${snapshot.id}:${page.file}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const files = snapshot.files;
  const assets = (globalCache as { folioAssetSets?: WeakMap<Snapshot, Set<string>> }).folioAssetSets ??= new WeakMap();
  let set = assets.get(snapshot);
  if (!set) { set = new Set(snapshot.assets); assets.set(snapshot, set); }
  const known = set;
  const processed = await processMarkdown(bodyOf(page), { fromFile: page.file, title: page.title, pageForFile: (file) => files[file], hasAsset: (file) => known.has(file) });
  if (cache.size >= MAX_CACHED) cache.delete(cache.keys().next().value as string);
  cache.set(key, processed);
  return processed;
}

const headingTag = (level: 1 | 2 | 3 | 4 | 5 | 6) => {
  const Tag = `h${level}` as const;
  return function Heading({ node, children, id, ...rest }: ComponentProps<typeof Tag> & { node?: Element }) {
    void node;
    return <Tag id={id} {...rest}>{id ? <a className="heading-anchor" href={`#${id}`} aria-label="Link to this section">#</a> : null}{children}</Tag>;
  };
};

const components = {
  pre: ({ node }: { node?: Element }) => <CodeBlock node={node} />,
  h1: headingTag(1), h2: headingTag(2), h3: headingTag(3), h4: headingTag(4), h5: headingTag(5), h6: headingTag(6),
  div: ({ node, children, ...rest }: ComponentProps<"div"> & { node?: Element }) => {
    const props = node?.properties ?? {};
    const kind = props["data-callout"];
    if (typeof kind === "string" && kind in CALLOUTS) {
      const parts = Array.isArray(children) ? (children as ReactNode[]) : [children];
      const first = node?.children[0];
      const title = first?.type === "element" ? toString(first) : CALLOUTS[kind as CalloutKind];
      return <Callout kind={kind as CalloutKind} title={title}>{parts.slice(1)}</Callout>;
    }
    if (props["data-tabs"] !== undefined) {
      let labels: string[] = [];
      try { labels = JSON.parse(String(props["data-tab-labels"])) as string[]; } catch { /* the labels are written by Folio itself */ }
      return <CodeTabs labels={labels}>{children}</CodeTabs>;
    }
    return <div {...rest}>{children}</div>;
  },
  a: ({ node, href = "", children, ...rest }: ComponentProps<"a"> & { node?: Element }) => {
    void node;
    if (href.startsWith("/") && !href.startsWith("//")) return <Link href={href}>{children}</Link>;
    return <a href={href} {...rest}>{children}</a>;
  },
  img: ({ node, alt = "", ...rest }: ComponentProps<"img"> & { node?: Element }) => {
    void node;
    // eslint-disable-next-line @next/next/no-img-element -- documentation images come from the content repository and keep their own size
    return <img alt={alt} {...rest} />;
  },
};

/** Renders a processed page as React. The tree was sanitized before Folio's own transforms, and only these components turn it into markup. */
export function renderTree(tree: Root): ReactNode {
  return toJsxRuntime(tree, { Fragment, jsx, jsxs, passNode: true, components: components as never, elementAttributeNameCase: "react" });
}

export async function Markdown({ snapshot, page }: { snapshot: Snapshot; page: PageEntry }) {
  const { tree } = await processPage(snapshot, page);
  return <div className="prose-folio">{renderTree(tree)}</div>;
}
