import "./styles/main.css";
import "./styles/themes.css";
import "./styles/components.css";

import { App } from "./app";

window.addEventListener("DOMContentLoaded", () => {
  const root = document.getElementById("app");
  if (root) void new App(root).start();
});
