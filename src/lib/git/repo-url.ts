import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

export type RepoUrl = {
  kind: "https" | "ssh" | "file";
  /** What is passed to git. An scp-like address becomes an ssh:// URL. */
  url: string;
  host: string;
  /** `owner/name` without `.git`, or the full path for other hosts. */
  path: string;
};

export type ParsedRepoUrl = { ok: true; repo: RepoUrl } | { ok: false; error: string };

/** True for loopback, private, link-local, unique-local and unspecified addresses (IPv4 and IPv6). */
export function isPrivateAddress(address: string): boolean {
  const value = address.toLowerCase().replace(/^\[|\]$/g, "");
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(value);
  if (mapped) return isPrivateAddress(mapped[1] as string);
  if (isIP(value) === 4) {
    const [a = 0, b = 0] = value.split(".").map(Number);
    return a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 192 && b === 0) || (a === 198 && (b === 18 || b === 19)) || a >= 224;
  }
  if (isIP(value) === 6) return value === "::" || value === "::1" || /^f[cd]/.test(value) || /^fe[89ab]/.test(value) || value.startsWith("ff");
  return false;
}

const HOST = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)*$/i;
const USER = /^[A-Za-z0-9._-]{1,64}$/;
const CONTROL = /[\u0000-\u001f\u007f\s\\]/;

/**
 * Checks a repository address. Only https and ssh remotes are accepted. Local paths and file:// are refused unless
 * `allowFile` is set, which the caller only does outside production so tests can use a local bare repository.
 */
export function parseRepoUrl(input: string, options: { allowFile?: boolean } = {}): ParsedRepoUrl {
  const raw = input.trim();
  if (!raw) return { ok: false, error: "Enter the address of a Git repository." };
  if (raw.length > 500) return { ok: false, error: "The address is too long." };
  if (raw.startsWith("-")) return { ok: false, error: "The address cannot start with a dash." };
  if (CONTROL.test(raw)) return { ok: false, error: "The address cannot contain spaces or control characters." };

  if (/^file:\/\//i.test(raw)) {
    if (!options.allowFile) return { ok: false, error: "file:// addresses are not allowed. Use https or ssh." };
    return { ok: true, repo: { kind: "file", url: raw, host: "", path: raw.replace(/^file:\/\//i, "") } };
  }

  // scp-like: git@github.com:owner/repo.git
  const scp = /^([A-Za-z0-9._-]+)@([A-Za-z0-9.-]+):(?!\/\/)(.+)$/.exec(raw);
  if (scp) {
    const [, user, host, path] = scp as unknown as [string, string, string, string];
    return buildRemote("ssh", user, host, "", path.replace(/^\/+/, ""));
  }

  let url: URL;
  try { url = new URL(raw); } catch { return { ok: false, error: "This is not a valid address. Use https://host/owner/repo.git or git@host:owner/repo.git." }; }
  if (url.protocol !== "https:" && url.protocol !== "ssh:") return { ok: false, error: `${url.protocol.replace(":", "")}:// addresses are not allowed. Use https or ssh.` };
  if (url.password || (url.protocol === "https:" && url.username)) return { ok: false, error: "Do not put credentials in the address. Use the access token field." };
  if (url.search || url.hash) return { ok: false, error: "The address cannot have a query or a fragment." };
  return buildRemote(url.protocol === "https:" ? "https" : "ssh", url.username, url.hostname, url.port, url.pathname.replace(/^\/+/, ""));
}

function buildRemote(kind: "https" | "ssh", user: string, hostname: string, port: string, path: string): ParsedRepoUrl {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (!host || (!HOST.test(host) && isIP(host) === 0)) return { ok: false, error: "The host name is not valid." };
  if (host === "localhost" || host.endsWith(".localhost")) return { ok: false, error: "Local addresses are not allowed." };
  if (kind === "ssh" && !USER.test(user || "git")) return { ok: false, error: "The ssh user name is not valid." };
  const cleanPath = path.replace(/\/+$/, "");
  if (!cleanPath || cleanPath.split("/").some((part) => part === ".." || part === "." || part === "") || /^[-]/.test(cleanPath)) return { ok: false, error: "The repository path is not valid." };
  if (!/^[A-Za-z0-9._~/@+-]+$/.test(cleanPath)) return { ok: false, error: "The repository path has characters that are not allowed." };
  if (port && !/^\d{1,5}$/.test(port)) return { ok: false, error: "The port is not valid." };
  const shown = isIP(host) === 6 ? `[${host}]` : host;
  const authority = `${kind === "ssh" ? `${user || "git"}@` : ""}${shown}${port ? `:${port}` : ""}`;
  return { ok: true, repo: { kind, url: `${kind}://${authority}/${cleanPath}`, host, path: cleanPath.replace(/\.git$/, "") } };
}

/**
 * Refuses hosts that resolve to private addresses (SSRF), unless `allowPrivate` is set for an internal Git server.
 * A name is resolved right before the connection. A determined DNS rebinding attack can still race this check, which
 * is why the admin controls the address and the check is on by default.
 */
export async function assertPublicHost(repo: RepoUrl, allowPrivate: boolean): Promise<void> {
  if (repo.kind === "file" || allowPrivate) return;
  if (isIP(repo.host)) {
    if (isPrivateAddress(repo.host)) throw new Error("The repository is on a private network address. Set ALLOW_PRIVATE_HOSTS=true to allow it.");
    return;
  }
  let addresses: { address: string }[];
  try { addresses = await lookup(repo.host, { all: true }); } catch { throw new Error(`Could not resolve ${repo.host}.`); }
  if (addresses.some((entry) => isPrivateAddress(entry.address))) throw new Error(`${repo.host} resolves to a private network address. Set ALLOW_PRIVATE_HOSTS=true to allow it.`);
}

/** Where the repository's web page and its editor live, for the "Edit this page" link. Null for unknown hosts. */
export function webBase(repo: RepoUrl): { host: "github" | "gitlab" | "codeberg"; base: string } | null {
  if (repo.kind === "file") return null;
  const host = repo.host === "github.com" ? "github" : repo.host === "gitlab.com" ? "gitlab" : repo.host === "codeberg.org" ? "codeberg" : null;
  return host ? { host, base: `https://${repo.host}/${repo.path}` } : null;
}
