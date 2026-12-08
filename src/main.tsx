import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { HashRouter } from "react-router-dom";
import { App } from "./App";
import { ProgressProvider } from "./progress/ProgressProvider";
import { I18nProvider } from "./i18n";
import { MicrophoneProvider } from "./microphone/MicrophoneProvider";
import "./styles/tokens.css";
import "./styles/global.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <I18nProvider>
      <ProgressProvider>
        <MicrophoneProvider>
          <HashRouter>
            <App />
          </HashRouter>
        </MicrophoneProvider>
      </ProgressProvider>
    </I18nProvider>
  </StrictMode>,
);
