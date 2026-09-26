import { AlertTriangleIcon, InfoIcon, LightbulbIcon, MessageSquareWarningIcon, OctagonAlertIcon } from "lucide-react";
import type { ReactNode } from "react";

import type { CalloutKind } from "@/lib/content/markdown";

const ICONS = { note: InfoIcon, tip: LightbulbIcon, important: MessageSquareWarningIcon, warning: AlertTriangleIcon, caution: OctagonAlertIcon } as const;

/** A GitHub style callout: `> [!NOTE]`, `> [!TIP]`, `> [!IMPORTANT]`, `> [!WARNING]` or `> [!CAUTION]`. */
export function Callout({ kind, title, children }: { kind: CalloutKind; title: string; children: ReactNode }) {
  const Icon = ICONS[kind];
  return (
    <div className="callout" data-callout={kind} role="note">
      <p className="callout-title"><Icon aria-hidden />{title}</p>
      {children}
    </div>
  );
}
