import { PageHeader } from "../components/PageHeader";
import { AudioToolsPanel } from "../components/AudioToolsPanel";
import { ToolLinks } from "../components/ToolLinks";
import { useI18n } from "../i18n";

/** Hub for the reference sounds and the guitar tool pages, separate from the exercise catalogue. */
export function ToolsPage() {
  const { t } = useI18n();

  return (
    <div className="page">
      <PageHeader eyebrow={t("toolsEyebrow")} title={t("toolsTitle")} description={t("toolsDescription")} />
      <AudioToolsPanel />
      <ToolLinks />
    </div>
  );
}
