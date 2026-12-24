import "./styles/main.css";
import "./styles/themes.css";
import "./styles/components.css";

import { App } from "./app";
import { loadSettings } from "./services/settings";

const root = document.getElementById("app");
if (root) void loadSettings().then((settings) => new App(root, settings).start());
