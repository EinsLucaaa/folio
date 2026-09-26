import { describe, expect, it } from "vitest";

import { searchIndex } from "@/lib/search";
import type { SearchIndex } from "@/lib/content/types";

const index: SearchIndex = {
  v: 1,
  pages: {
    "haste/api": { t: "API", s: "Haste", d: "Endpoints." },
    "hush/self-hosting": { t: "Self-hosting", s: "Hush", d: "Run Hush with Docker." },
    "folio/git-sync": { t: "Git sync and webhooks", s: "Folio", d: "How Folio syncs." },
  },
  chunks: [
    { p: "haste/api", a: "", h: "", x: "The API is compatible with Hastebin. Send a POST request to create a paste." },
    { p: "haste/api", a: "raw-links", h: "Raw links", x: "Append the key to /raw to get plain text." },
    { p: "hush/self-hosting", a: "", h: "", x: "Run Hush with Docker Compose. Set the storage driver first." },
    { p: "hush/self-hosting", a: "docker", h: "Docker", x: "docker compose up -d starts the server." },
    { p: "folio/git-sync", a: "webhook", h: "Webhook", x: "POST /api/sync with the X-Hub-Signature-256 header pulls immediately." },
  ],
};

describe("searchIndex", () => {
  it("finds a page by title and shows its heading context", () => {
    const hits = searchIndex(index, "raw links");
    expect(hits[0]).toMatchObject({ path: "haste/api", heading: "Raw links", anchor: "raw-links", section: "Haste" });
  });
  it("requires every word to match", () => {
    expect(searchIndex(index, "docker webhook")).toEqual([]);
    expect(searchIndex(index, "docker compose").map((hit) => hit.path)).toContain("hush/self-hosting");
  });
  it("ranks title matches above body matches", () => {
    expect(searchIndex(index, "api")[0]?.path).toBe("haste/api");
  });
  it("matches without regard to case and accents", () => {
    expect(searchIndex(index, "HASTEBIN")[0]?.path).toBe("haste/api");
    expect(searchIndex({ ...index, chunks: [{ p: "haste/api", a: "", h: "", x: "Café über" }] }, "cafe uber")).toHaveLength(1);
  });
  it("returns a snippet with the marked words", () => {
    const hit = searchIndex(index, "signature")[0];
    expect(hit?.snippet.text).toContain("X-Hub-Signature-256");
    const [start, end] = hit?.snippet.marks[0] ?? [0, 0];
    expect(hit?.snippet.text.slice(start, end).toLowerCase()).toBe("signature");
  });
  it("returns nothing for empty or unmatched queries", () => {
    expect(searchIndex(index, "  ")).toEqual([]);
    expect(searchIndex(index, "zzzz")).toEqual([]);
  });
});
