export const SITE = {
  name: "Folio",
  tagline: "Docs from a Git repository.",
  description: "A minimal, self-hosted documentation site. Folio clones a Git repository and renders its Markdown files, with search, a sidebar and no database.",
  repo: "https://github.com/EinsLucaaa/folio",
  image: "ghcr.io/einslucaaa/folio",
} as const;

/** The default accent: a calm indigo. A site or a section overrides it in folio.json or _meta.json. */
export const DEFAULT_ACCENT = "#818cf8";
