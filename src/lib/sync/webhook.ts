import { createHmac, timingSafeEqual } from "node:crypto";

export const MAX_WEBHOOK_BYTES = 1024 * 1024;

const safeEqual = (a: string, b: string): boolean => {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
};

/** GitHub signs the raw body with the webhook secret (HMAC SHA-256) and sends it as `sha256=<hex>`. */
export function verifyGithubSignature(secret: string, rawBody: string | Buffer, header: string | null): boolean {
  if (!header || !header.startsWith("sha256=")) return false;
  const expected = `sha256=${createHmac("sha256", secret).update(rawBody).digest("hex")}`;
  return safeEqual(expected, header.trim());
}

export type WebhookAuth = { ok: true; via: "github" | "gitlab" | "bearer" } | { ok: false };

/**
 * A webhook is trusted when it proves it knows the secret. GitHub proves it with a signature over the body, GitLab
 * sends the secret as `X-Gitlab-Token`, and scripts and other hosts send `Authorization: Bearer <secret>`.
 */
export function authorizeWebhook(secret: string, headers: Headers, rawBody: string | Buffer): WebhookAuth {
  const signature = headers.get("x-hub-signature-256");
  if (signature) return verifyGithubSignature(secret, rawBody, signature) ? { ok: true, via: "github" } : { ok: false };
  const gitlab = headers.get("x-gitlab-token");
  if (gitlab) return safeEqual(gitlab, secret) ? { ok: true, via: "gitlab" } : { ok: false };
  const bearer = /^Bearer\s+(.+)$/i.exec(headers.get("authorization") ?? "")?.[1];
  if (bearer) return safeEqual(bearer.trim(), secret) ? { ok: true, via: "bearer" } : { ok: false };
  return { ok: false };
}

/** What a verified webhook asks for: nothing (a ping), a sync, or to be ignored because another branch moved. */
export function webhookAction(headers: Headers, body: string, branch: string): "pong" | "sync" | "ignore" {
  const event = headers.get("x-github-event") ?? headers.get("x-gitlab-event");
  if (event === "ping") return "pong";
  if (!event) return "sync";
  if (event !== "push" && event !== "Push Hook") return "ignore";
  try {
    const ref = (JSON.parse(body) as { ref?: unknown }).ref;
    return typeof ref === "string" && ref !== `refs/heads/${branch}` ? "ignore" : "sync";
  } catch {
    return "sync";
  }
}

/** Reads a request body but gives up past the limit, so a webhook cannot be used to fill memory. */
export async function readLimited(request: Request, maxBytes = MAX_WEBHOOK_BYTES): Promise<string | null> {
  const declared = Number(request.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > maxBytes) return null;
  if (!request.body) return "";
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) { await reader.cancel(); return null; }
    chunks.push(value);
  }
  return Buffer.concat(chunks).toString("utf8");
}
