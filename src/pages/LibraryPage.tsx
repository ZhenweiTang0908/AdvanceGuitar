import { PageHeader } from "../components/PageHeader";
import { ExerciseBrowser } from "../components/ExerciseBrowser";
import { useI18n } from "../i18n";

/** Practice library: the exercise catalogue. Audio and guitar tools live on /tools. */
export function LibraryPage() {
  const { t } = useI18n();

  return (
    <div className="page">
      <PageHeader eyebrow={t("library")} title={t("libraryTitle")} description={t("libraryDescription")} />
      <ExerciseBrowser />
    </div>
  );
}
