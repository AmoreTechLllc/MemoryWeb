import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/react";
import Framework7 from "framework7/lite-bundle";
import Framework7React from "framework7-react";
import "@fontsource-variable/newsreader";
import "@fontsource/ibm-plex-mono/400.css";
import "@fontsource/ibm-plex-mono/500.css";
import "material-symbols/rounded.css";
import "framework7-icons/css/framework7-icons.css";
import "./index.css";
import "./f7-paper.css";
import { startAppUpdate } from "./lib/appUpdate";
import { loadLanguage } from "./lib/i18n/language";
import { startSideRail } from "./lib/sideRail";

const interfaceFontChoices = ["system", "inter", "hanken", "instrument"];
const savedInterfaceFont = localStorage.getItem("paper-interface-font");
document.documentElement.dataset.interfaceFont =
  interfaceFontChoices.find((choice) => choice === savedInterfaceFont) ??
  "system";

startAppUpdate();
startSideRail();

// Framework7.use is the library's global plugin registration API, not a React hook.
// eslint-disable-next-line react-hooks/rules-of-hooks
Framework7.use(Framework7React);

// The app is imported only once its language is there: many of its texts are made as its files load. This is a promise
// and not a top-level await, because the app's file imports from this one and would wait for it forever.
void loadLanguage()
  .then(() => import("./App.tsx"))
  .then(({ default: App }) => {
    createRoot(document.getElementById("root")!).render(
      <StrictMode>
        <I18nProvider i18n={i18n}>
          <App />
        </I18nProvider>
      </StrictMode>,
    );
  });
