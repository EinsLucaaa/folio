import { parse } from "yaml";
import { z } from "zod";

import { safeColor } from "@/lib/themes";

export interface Frontmatter {
  title?: string;
  description?: string;
  order?: number;
  icon?: string;
  hidden?: boolean;
  redirect?: string;
  layout?: string;
  logo?: string;
  banner?: string;
  accent?: string;
}

const text = (max: number) => z.string().trim().min(1).max(max).optional().catch(undefined);

const schema = z.object({
  title: text(200),
  description: text(500),
  order: z.number().finite().optional().catch(undefined),
  icon: text(60),
  hidden: z.boolean().optional().catch(undefined),
  redirect: text(500),
  layout: text(40),
  logo: text(500),
  banner: text(500),
  accent: z.string().transform((value) => safeColor(value) ?? undefined).optional().catch(undefined),
});

/** Splits a leading `---` YAML block from the Markdown and validates the known keys. Unknown keys are ignored. */
export function parseFrontmatter(source: string): { data: Frontmatter; body: string; bodyOffset: number; error: string | null } {
  const text = source.replace(/^﻿/, "");
  const bom = source.length - text.length;
  const match = /^---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(text);
  if (!match) return { data: {}, body: text, bodyOffset: bom, error: null };
  const bodyOffset = bom + match[0].length;
  try {
    const raw: unknown = parse(match[1] as string);
    const value = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
    const parsed = schema.parse(value);
    const data = Object.fromEntries(Object.entries(parsed).filter(([, item]) => item !== undefined)) as Frontmatter;
    return { data, body: text.slice(match[0].length), bodyOffset, error: null };
  } catch (error) {
    return { data: {}, body: text.slice(match[0].length), bodyOffset, error: error instanceof Error ? error.message.split("\n")[0] ?? "Invalid frontmatter." : "Invalid frontmatter." };
  }
}
