import { env } from "@/lib/env";
import { isSyncing, requestSync } from "@/lib/sync/service";
import { authorizeWebhook, MAX_WEBHOOK_BYTES, readLimited, webhookAction } from "@/lib/sync/webhook";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" };
const fail = (status: number, code: string, message: string) => Response.json({ error: { code, message } }, { status, headers: NO_STORE });

/**
 * Pulls the repository right now. It is off until SYNC_SECRET is set. A GitHub push webhook proves itself with
 * `X-Hub-Signature-256`, GitLab with `X-Gitlab-Token`, and a script with `Authorization: Bearer <secret>`. The answer
 * is 202 at once, because the sync runs in the background and would outlast a webhook's timeout.
 */
export async function POST(request: Request) {
  const secret = env.SYNC_SECRET;
  if (!secret) return fail(404, "WEBHOOK_DISABLED", "The sync webhook is not enabled on this server.");
  const body = await readLimited(request, MAX_WEBHOOK_BYTES);
  if (body === null) return fail(413, "TOO_LARGE", "The request body is too large.");
  if (!authorizeWebhook(secret, request.headers, body).ok) return fail(401, "UNAUTHORIZED", "The signature or the secret is wrong.");
  const action = webhookAction(request.headers, body, env.REPO_BRANCH);
  if (action === "pong") return Response.json({ ok: true, message: "pong" }, { headers: NO_STORE });
  if (action === "ignore") return Response.json({ ok: true, status: "ignored", message: `Not a push to ${env.REPO_BRANCH}.` }, { status: 202, headers: NO_STORE });
  const running = isSyncing();
  void requestSync("webhook");
  return Response.json({ ok: true, status: running ? "queued" : "started" }, { status: 202, headers: NO_STORE });
}
