import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import Framework7 from "framework7/lite-bundle";
import Framework7React from "framework7-react";
import "@fontsource-variable/newsreader";
import "@fontsource/ibm-plex-mono/400.css";
import "@fontsource/ibm-plex-mono/500.css";
import "material-symbols/rounded.css";
import "framework7-icons/css/framework7-icons.css";
import "./index.css";
import "./f7-paper.css";
import App from "./App.tsx";
import { startAppUpdate } from "./lib/appUpdate";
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

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
