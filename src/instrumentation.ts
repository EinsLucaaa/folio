export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { announceSetup, startSyncLoop } = await import("./lib/sync/service");
  await announceSetup();
  startSyncLoop();
}
