import "@fontsource-variable/oxanium/wght.css";

import "./styles/main.css";
import "./styles/themes.css";
import "./styles/components.css";

import { App } from "./app";
import { setLocale } from "./i18n";
import { loadSettings } from "./services/settings";

const root = document.getElementById("app");
if (root) {
  void loadSettings().then(({ settings, locale }) => {
    setLocale(locale);
    return new App(root, settings).start();
  });
}
