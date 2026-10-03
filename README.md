<div align="center">

<img src="docs/assets/banner.svg" alt="Folio: docs from a Git repository" width="100%">

<br>

<p align="center">
  <a href="https://nextjs.org"><img src="https://www.shieldcn.dev/badge/Next.js-16-black.svg?logo=next.js&variant=outline&logoColor=a1a1aa&theme=zinc" alt="Next.js 16"></a>
  <a href="https://www.typescriptlang.org"><img src="https://www.shieldcn.dev/badge/TypeScript-strict-black.svg?logo=typescript&variant=outline&logoColor=3178c6&theme=zinc" alt="TypeScript strict"></a>
  <a href="https://tailwindcss.com"><img src="https://www.shieldcn.dev/badge/Tailwind_CSS-4-black.svg?logo=tailwindcss&variant=outline&logoColor=06b6d4&theme=zinc" alt="Tailwind CSS 4"></a>
  <a href="#run-it"><img src="https://www.shieldcn.dev/badge/Docker-ready-black.svg?logo=docker&variant=outline&logoColor=2496ed&theme=zinc" alt="Docker ready"></a>
  <a href="#git-sync"><img src="https://www.shieldcn.dev/badge/No-database-black.svg?variant=outline&theme=zinc" alt="No database"></a>
</p>

**Docs from a Git repository.**<br>
A minimal, self-hosted documentation site. Folio clones a repository, renders its Markdown and keeps it fresh on a timer or a webhook. No database, no build step.

[Run it](#run-it) · [Content](#content) · [Git sync](#git-sync) · [Endpoints](#endpoints) · [Configuration](#configuration)

</div>

<br>

<p align="center">
  <img src="docs/assets/shot-home.png" alt="The landing page with a card for every project" width="49%">
  <img src="docs/assets/shot-project.png" alt="A project page with its banner, logo and accent colour" width="49%">
</p>
<p align="center">
  <img src="docs/assets/shot-docs.png" alt="A docs page with sidebar, on this page list and highlighted code" width="49%">
  <img src="docs/assets/shot-search.png" alt="Full-text search in the command palette" width="49%">
</p>
<p align="center">
  <img src="docs/assets/shot-light.png" alt="The light theme" width="49%">
  <img src="docs/assets/shot-setup.png" alt="The first-run setup wizard" width="49%">
</p>
<p align="center">
  <img src="docs/assets/shot-admin.png" alt="The admin area with the sync status" width="49%">
  <img src="docs/assets/shot-404.png" alt="The terminal style 404 page" width="49%">
</p>

## Features

| | |
|---|---|
| **Git is the source** | A shallow clone with the `git` CLI, on a timer (default 5 minutes) and on a webhook. Public repositories, access tokens and deploy keys |
| **Atomic and safe** | Every sync builds in a fresh directory and swaps in with a rename. A failed pull keeps serving the last good version. https and ssh addresses only, with private network hosts blocked |
| **Content model** | Folders are sections, `.md` files are pages. Frontmatter (`title`, `description`, `order`, `icon`, `hidden`, `redirect`), `folio.json` for the site and `_meta.json` per folder |
| **Several projects** | A project grid on the landing page. Every top-level folder brings its own logo, banner and accent colour |
| **GitHub-style Markdown** | Tables, task lists, callouts, footnotes, heading anchors, image captions and galleries, tabs, Shiki code with titles, line highlights and line numbers. Raw HTML is dropped and the result is sanitized |
| **Search** | Full-text index built at sync time, searched in the browser through the command palette on `Cmd/Ctrl + K`, with section context and snippets |
| **Navigation** | Sidebar with collapsible groups, on this page, previous and next, breadcrumbs, edit on GitHub and last updated dates from `git log` |
| **Assets** | Relative links and images work. Files come through a safe route with a type allow list, no traversal and sandboxed SVG |
| **SEO and LLMs** | `sitemap.xml`, `robots.txt`, `/llms.txt`, `/llms-full.txt`, an Atom feed, canonical URLs, a preview image per page, `security.txt`, and `<page>.md` for any page |
| **Design** | Geist, calm and flat. A dark and a light theme that follow the system, an accent from your content, a drawer sidebar on mobile, a print stylesheet |
| **Setup wizard** | Repository, sync, address and admin sign in, with a setup code from the log. It runs again under `/admin/settings` |
| **Admin (optional)** | Sign in with GitHub, stateless, only to protect `/admin`: sync status, commit, warnings and a sync button |
| **Small** | One Next.js app in an Alpine image with the `git` binary |

## Run it

One compose file runs Folio from the published image `ghcr.io/einslucaaa/folio` (tags: `edge` follows main, `latest` and `1.2.3` are releases, `sha-<commit>`):

```bash
curl -O https://raw.githubusercontent.com/EinsLucaaa/folio/main/docker-compose.yml
docker compose up -d
docker compose logs app    # prints the setup code
```

Open http://localhost:3000, enter the setup code, and answer the wizard: repository address, branch, access, sync interval, webhook and public URL. The answers go to the `folio_data` volume (`/app/data/config.json`, readable only by Folio) and apply at once.

To configure by file, put a `.env` next to the compose file (see `.env.example`). Environment variables override the wizard. Pin a release with `FOLIO_IMAGE_TAG`. Put a reverse proxy with TLS in front of port 3000 and set `TRUST_PROXY=true`.

### Development

Needs Node.js 22 or newer and `git`.

```bash
git clone https://github.com/EinsLucaaa/folio
cd folio
npm install
REPO_URL=file:///path/to/your/docs npm run dev
```

`file://` addresses work outside production only, so you can point Folio at a folder on disk. Run `npm test` for the tests and `npm run typecheck && npm run lint` before you push.

## Content

```text
folio.json            site title, logo, accent, nav, footer, social links, projects
index.md              landing page (layout: projects shows the project grid)
haste/
  _meta.json          title, icon, order, items, logo, banner, accent
  index.md            the section's landing page
  getting-started.md
  assets/             images, served at /assets/haste/assets/…
```

```markdown
---
title: Getting started
description: Install it in five minutes.
order: 1
icon: rocket
---

# Getting started

> [!NOTE]
> Callouts, tables, tabs and code titles work like they do on GitHub.
```

The full rules are in the [content model](https://github.com/EinsLucaaa/docs/blob/main/folio/content-model.md) and the [writing guide](https://github.com/EinsLucaaa/docs/blob/main/folio/writing-guide.md).

## Git sync

| Setting | |
|---|---|
| `REPO_URL` | An `https://…` or `ssh://…` / `git@host:…` address. Local paths and `file://` are refused in production |
| `REPO_BRANCH`, `REPO_SUBFOLDER` | The branch and an optional folder to serve |
| `REPO_TOKEN` | A read-only access token for a private repository, sent as an HTTP header |
| `REPO_DEPLOY_KEY` | A read-only SSH deploy key |
| `SYNC_INTERVAL_MINUTES` | Timer, default 5. `0` turns it off |
| `SYNC_SECRET` | Turns on `POST /api/sync` |

A sync asks the remote for the branch tip first and stops when nothing changed. Otherwise it clones into a temporary directory, builds the pages, the sidebar and the search index, and only then swaps. Errors are recorded and the last good version keeps serving. Tokens and keys live in `config.json` with mode 600 and are never shown again.

For an instant update, add a webhook: GitHub payload URL `https://docs.example.com/api/sync`, content type `application/json`, your `SYNC_SECRET` and the push event. Folio verifies `X-Hub-Signature-256`. GitLab (`X-Gitlab-Token`) and scripts (`Authorization: Bearer`) work too.

## Endpoints

| Address | Description |
|---|---|
| `/{path}` | A page. `/{path}.md` returns its Markdown |
| `POST /api/sync` | The webhook |
| `GET /api/health` | Health check |
| `/assets/{path}` | Files from the repository |
| `/search-index.json` | The search index |
| `/sitemap.xml`, `/robots.txt`, `/feed.xml` | For search engines and readers |
| `/llms.txt`, `/llms-full.txt` | For language models |
| `/og/{path}` | The preview image of a page |
| `/licenses` | Open source licenses |
| `/admin`, `/setup` | Admin area and setup wizard |

## Private docs

Folio can sit behind any OpenID Connect provider, for example [Tano ID](https://id.tanomc.net), Keycloak, Authentik or Google. Register Folio there with the redirect URI `<NEXT_PUBLIC_APP_URL>/api/auth/callback/oidc`, then set:

```env
NEXT_PUBLIC_APP_URL=https://docs.example.com
BETTER_AUTH_SECRET=<openssl rand -base64 32>
OIDC_ISSUER=https://id.example.com
OIDC_CLIENT_ID=folio
OIDC_CLIENT_SECRET=...
OIDC_NAME=Tano ID
REQUIRE_LOGIN=true
ALLOWED_GROUPS=staff
ADMIN_GROUPS=admin
```

With `REQUIRE_LOGIN` every page, file and API route needs a session, except `/sign-in`, `/api/health` and the sync webhook. Accounts the allow lists reject land on `/forbidden`. Groups come from the `groups` claim of the ID token (`OIDC_GROUPS_CLAIM`), read at sign in, so a role change applies after `SESSION_HOURS`. Without an ID token Folio asks the userinfo endpoint. Providers without discovery work with `OIDC_AUTHORIZATION_URL`, `OIDC_TOKEN_URL` and `OIDC_USERINFO_URL`. If `REQUIRE_LOGIN` is on and no provider works, Folio answers 503 instead of opening up.

## Configuration

| Variable | Default | Description |
|---|---|---|
| `NEXT_PUBLIC_APP_URL` | `http://localhost:3000` | Public address |
| `TRUST_PROXY` | `false` | Trust `X-Forwarded-Host` and `X-Forwarded-Proto` |
| `DATA_DIR` | `./data` | Clones and sync state |
| `FOLIO_CONFIG_PATH` | `./data/config.json` | Where the wizard saves |
| `SYNC_DEPTH` | `100` | Commits fetched for last updated dates |
| `ALLOW_PRIVATE_HOSTS` | `false` | Allow a Git server on a private network |
| `BETTER_AUTH_SECRET`, `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` | unset | Sign in with GitHub for `/admin` |
| `ADMIN_GITHUB_USERS` | empty | GitHub logins or ids allowed in `/admin` |
| `OIDC_ISSUER`, `OIDC_CLIENT_ID`, `OIDC_CLIENT_SECRET` | unset | Sign in with any OpenID Connect provider, see [Private docs](#private-docs) |
| `REQUIRE_LOGIN` | `false` | Everyone must sign in to read |
| `ALLOWED_GROUPS`, `ALLOWED_EMAIL_DOMAINS`, `ALLOWED_USERS` | empty | Who may read a private site. All empty: every user of the provider |
| `ADMIN_GROUPS`, `ADMIN_USERS` | empty | Who may open `/admin` |
| `SETUP_TOKEN` | generated | The setup code |

All settings are in `.env.example` and in the docs.

## Tech stack

- **Framework:** Next.js 16 (App Router, Server Components)
- **Markdown:** unified, remark-gfm, rehype-sanitize
- **Highlighting:** Shiki with CSS variable colours
- **Auth:** Better Auth with GitHub, stateless
- **Styling:** Tailwind CSS 4 and Geist
- **Testing:** Vitest

## Credits

Some interface components (command palette, terminal error pages, loader, status badges) come from [beUI](https://beui.dev).

## License

[MIT](LICENSE)
