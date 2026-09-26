import type { Element } from "hast";
import { toString } from "hast-util-to-string";
import { FileCodeIcon } from "lucide-react";

import { CopyButton } from "@/components/prose/copy-button";
import { highlightLines, parseFenceMeta } from "@/lib/highlight";

/** A fenced code block, highlighted on the server with Shiki. Line highlights, a title and line numbers come from the fence meta. */
export async function CodeBlock({ node }: { node?: Element }) {
  const code = node?.children.find((child): child is Element => child.type === "element" && child.tagName === "code");
  const text = code ? toString(code).replace(/\n$/, "") : "";
  const classes = Array.isArray(code?.properties.className) ? (code?.properties.className as string[]) : [];
  const language = classes.find((name) => name.startsWith("language-"))?.slice(9);
  const meta = parseFenceMeta(typeof code?.properties["data-meta"] === "string" ? (code.properties["data-meta"] as string) : undefined);
  const lines = await highlightLines(text, language);
  return (
    <figure className="code-block" data-numbers={meta.lineNumbers ? "" : undefined} data-language={language}>
      {meta.title ? <figcaption className="code-title"><FileCodeIcon className="size-3.5" aria-hidden />{meta.title}</figcaption> : null}
      <div className="relative">
        <pre tabIndex={0}>
          <code>
            {lines.map((tokens, index) => (
              <span key={index} className="code-line" data-highlighted={meta.highlight.has(index + 1) ? "" : undefined}>
                {tokens.map((token, at) => <span key={at} style={token.color ? { color: token.color } : undefined}>{token.content}</span>)}
                {"\n"}
              </span>
            ))}
          </code>
        </pre>
        <CopyButton text={text} className="code-copy text-muted-foreground" />
      </div>
    </figure>
  );
}
