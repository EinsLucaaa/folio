import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";

import { authorizeWebhook, readLimited, verifyGithubSignature, webhookAction } from "@/lib/sync/webhook";

const secret = "0123456789abcdef0123";
const sign = (body: string, key = secret) => `sha256=${createHmac("sha256", key).update(body).digest("hex")}`;

describe("verifyGithubSignature", () => {
  const body = JSON.stringify({ ref: "refs/heads/main" });
  it("accepts the right signature", () => {
    expect(verifyGithubSignature(secret, body, sign(body))).toBe(true);
  });
  it("rejects wrong, missing, tampered and malformed signatures", () => {
    expect(verifyGithubSignature(secret, body, sign(body, "another-secret-value"))).toBe(false);
    expect(verifyGithubSignature(secret, body, null)).toBe(false);
    expect(verifyGithubSignature(secret, `${body} `, sign(body))).toBe(false);
    expect(verifyGithubSignature(secret, body, "sha256=")).toBe(false);
    expect(verifyGithubSignature(secret, body, sign(body).replace("sha256=", "sha1="))).toBe(false);
    expect(verifyGithubSignature(secret, body, sign(body).slice(0, -2))).toBe(false);
  });
});

describe("authorizeWebhook", () => {
  const body = "{}";
  it("accepts a GitHub signature, a GitLab token and a bearer token", () => {
    expect(authorizeWebhook(secret, new Headers({ "x-hub-signature-256": sign(body) }), body)).toEqual({ ok: true, via: "github" });
    expect(authorizeWebhook(secret, new Headers({ "x-gitlab-token": secret }), body)).toEqual({ ok: true, via: "gitlab" });
    expect(authorizeWebhook(secret, new Headers({ authorization: `Bearer ${secret}` }), body)).toEqual({ ok: true, via: "bearer" });
  });
  it("rejects everything else", () => {
    expect(authorizeWebhook(secret, new Headers(), body).ok).toBe(false);
    expect(authorizeWebhook(secret, new Headers({ authorization: "Bearer nope" }), body).ok).toBe(false);
    expect(authorizeWebhook(secret, new Headers({ "x-gitlab-token": "nope" }), body).ok).toBe(false);
    // A bad signature is not rescued by a good bearer token.
    expect(authorizeWebhook(secret, new Headers({ "x-hub-signature-256": "sha256=00", authorization: `Bearer ${secret}` }), body).ok).toBe(false);
  });
});

describe("webhookAction", () => {
  it("answers a ping, syncs on a push to the branch and ignores other branches and events", () => {
    expect(webhookAction(new Headers({ "x-github-event": "ping" }), "{}", "main")).toBe("pong");
    expect(webhookAction(new Headers({ "x-github-event": "push" }), '{"ref":"refs/heads/main"}', "main")).toBe("sync");
    expect(webhookAction(new Headers({ "x-github-event": "push" }), '{"ref":"refs/heads/dev"}', "main")).toBe("ignore");
    expect(webhookAction(new Headers({ "x-github-event": "issues" }), "{}", "main")).toBe("ignore");
    expect(webhookAction(new Headers({ "x-gitlab-event": "Push Hook" }), '{"ref":"refs/heads/main"}', "main")).toBe("sync");
    expect(webhookAction(new Headers(), "", "main")).toBe("sync");
  });
});

describe("readLimited", () => {
  it("reads small bodies and refuses large ones", async () => {
    expect(await readLimited(new Request("http://x", { method: "POST", body: "hello" }), 10)).toBe("hello");
    expect(await readLimited(new Request("http://x", { method: "POST", body: "x".repeat(50) }), 10)).toBeNull();
  });
});
