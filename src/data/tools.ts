import { Gauge, Guitar, LayoutGrid } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { MessageKey } from "../i18n";

export interface PracticeTool {
  to: string;
  labelKey: MessageKey;
  icon: LucideIcon;
}

/** Guitar tool pages linked from the tools hub. */
export const PRACTICE_TOOLS: readonly PracticeTool[] = [
  { to: "/fretboard", labelKey: "openFretboard", icon: Guitar },
  { to: "/tuner", labelKey: "openTuner", icon: Gauge },
  { to: "/position-diagrams", labelKey: "openPositionDiagrams", icon: LayoutGrid },
];
