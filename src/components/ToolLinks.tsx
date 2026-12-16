import { Wrench } from "lucide-react";
import { Link } from "react-router-dom";
import { PRACTICE_TOOLS } from "../data/tools";
import { useI18n } from "../i18n";

/** Links to the guitar tool pages, driven by the shared tool registry. */
export function ToolLinks() {
  const { t } = useI18n();

  return (
    <section className="content-section panel">
      <div className="panel__heading">
        <div><strong>{t("guitarTools")}</strong><span>{t("guitarToolsHint")}</span></div>
        <Wrench aria-hidden="true" size={19} />
      </div>
      <div className="button-row">
        {PRACTICE_TOOLS.map(({ to, labelKey, icon: Icon }) => (
          <Link className="button button--secondary" key={to} to={to}>
            <Icon size={16} aria-hidden="true" />{t(labelKey)}
          </Link>
        ))}
      </div>
    </section>
  );
}
