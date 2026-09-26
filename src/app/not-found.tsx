import { SiteFrame } from "@/components/site/frame";
import { NotFoundTerminal } from "@/components/motion/not-found/terminal";
import { loadSnapshot } from "@/lib/sync/store";

export default function NotFound() {
  const snapshot = loadSnapshot()?.snapshot ?? null;
  return (
    <SiteFrame snapshot={snapshot}>
      <section className="grid min-h-[60dvh] place-items-center p-6">
        <NotFoundTerminal path="~/docs" command="cat page.md" error="cat: page.md: no such page" code="404" title="Page not found." description="It moved, was renamed, or never existed. Try the search." homeHref="/" homeLabel="Back to the docs" browseLabel={null} />
      </section>
    </SiteFrame>
  );
}
