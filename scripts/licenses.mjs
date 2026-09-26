// Collects every npm package the production build ships (the dependency tree of `dependencies`) with its licence and credits.
// Output: src/generated/licenses.json, rendered on /licenses.
import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

const root = process.cwd();
const rootPkg = JSON.parse(readFileSync(path.join(root, "package.json"), "utf8"));
const seen = new Set();
let bucket = [];

const licenseOf = (pkg) => {
  const raw = pkg.license ?? pkg.licenses;
  if (typeof raw === "string") return raw;
  if (raw && typeof raw === "object" && !Array.isArray(raw)) return raw.type ?? "Unknown";
  if (Array.isArray(raw)) return raw.map((item) => (typeof item === "string" ? item : item.type)).join(" OR ");
  return "Unknown";
};
const authorOf = (pkg) => {
  const a = pkg.author ?? pkg.contributors?.[0] ?? pkg.maintainers?.[0];
  const name = typeof a === "string" ? a : a?.name;
  return name ? name.replace(/\s*[<(].*$/, "").trim() : null;
};
const repoOf = (pkg) => {
  const url = typeof pkg.repository === "string" ? pkg.repository : pkg.repository?.url;
  const cleaned = url?.replace(/^git\+/, "").replace(/^git:\/\//, "https://").replace(/^ssh:\/\/git@/, "https://").replace(/\.git$/, "").replace(/^github:/, "https://github.com/");
  if (cleaned && /^https:\/\//.test(cleaned)) return cleaned;
  if (cleaned && /^[\w.-]+\/[\w.-]+$/.test(cleaned)) return `https://github.com/${cleaned}`;
  return pkg.homepage && /^https:\/\//.test(pkg.homepage) ? pkg.homepage : null;
};

function visit(name, from) {
  let dir;
  try {
    const requireFrom = createRequire(path.join(from, "noop.js"));
    for (const lookup of requireFrom.resolve.paths(name) ?? []) {
      if (existsSync(path.join(lookup, name, "package.json"))) { dir = path.join(lookup, name); break; }
    }
  } catch { return; }
  if (!dir) return;
  const pkg = JSON.parse(readFileSync(path.join(dir, "package.json"), "utf8"));
  const id = `${pkg.name}@${pkg.version}`;
  if (seen.has(id)) return;
  seen.add(id);
  const entry = { name: pkg.name, version: pkg.version, license: licenseOf(pkg), author: authorOf(pkg), url: repoOf(pkg), description: pkg.description ?? null };
  bucket.push(entry);
  for (const dep of Object.keys({ ...pkg.dependencies, ...pkg.optionalDependencies })) visit(dep, dir);
}

// One group per direct dependency: the package itself first, every package it pulls in that nobody listed before after it.
const byName = (a, b) => a.name.localeCompare(b.name) || a.version.localeCompare(b.version);
const groups = [];
for (const dep of Object.keys(rootPkg.dependencies).sort()) {
  bucket = [];
  visit(dep, root);
  const [head, ...rest] = bucket;
  if (head) groups.push({ ...head, deps: rest.sort(byName) });
}
const total = groups.reduce((sum, g) => sum + 1 + g.deps.length, 0);
mkdirSync(path.join(root, "src/generated"), { recursive: true });
writeFileSync(path.join(root, "src/generated/licenses.json"), `${JSON.stringify({ total, groups }, null, 1)}\n`);
console.log(`licenses: ${total} packages in ${groups.length} groups`);
