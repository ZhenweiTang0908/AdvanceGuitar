import { RotateCw } from "lucide-react";
import { useEffect, useState } from "react";
import { useI18n } from "../i18n";

/**
 * Rotates the app shell into a landscape workspace on narrow portrait screens.
 * The class is removed on unmount so navigating away always returns to normal.
 */
export function LandscapeToggle() {
  const { t } = useI18n();
  const [active, setActive] = useState(false);

  useEffect(() => {
    if (!active) return;
    const root = document.documentElement;
    root.classList.add("is-landscape");
    return () => root.classList.remove("is-landscape");
  }, [active]);

  return (
    <button
      className={`button landscape-toggle ${active ? "button--primary" : "button--secondary"}`}
      type="button"
      aria-pressed={active}
      onClick={() => setActive((current) => !current)}
    >
      <RotateCw aria-hidden="true" size={16} />
      {active ? t("exitLandscape") : t("landscapeMode")}
    </button>
  );
}
