import { t } from "../i18n";
import { deriveTheme, type CustomColors } from "../services/colors";
import { h, setText } from "../utils/dom";

const KEYS = ["background", "accent", "accent2"] as const;

/** Kendi temanın üç rengi; birleşim okunmuyorsa altında uyarı yazar */
export class ColorPickers {
  readonly el: HTMLDivElement;
  private inputs = new Map<keyof CustomColors, HTMLInputElement>();
  private warning = h("p", { class: "color-warning", attrs: { role: "status" } });
  private colors: CustomColors | null = null;

  constructor(onChange: (colors: CustomColors) => void) {
    const fields = KEYS.map((key) => {
      const input = h("input", { class: "color-input", attrs: { type: "color" } });
      input.addEventListener("input", () => {
        if (this.colors) onChange({ ...this.colors, [key]: input.value });
      });
      this.inputs.set(key, input);
      return h("label", { class: "color-field" }, [input, h("span", { text: t.customColors[key] })]);
    });
    this.el = h("div", { class: "color-pickers" }, [
      h("div", { class: "color-fields" }, fields),
      this.warning,
    ]);
  }

  /** `null`: kendi teması seçili değil, denetimler gizlenir */
  set(colors: CustomColors | null): void {
    this.colors = colors;
    this.el.hidden = !colors;
    if (!colors) return;
    for (const [key, input] of this.inputs) input.value = colors[key];
    const { problem } = deriveTheme(colors);
    setText(this.warning, problem ? t.colorProblems[problem] : "");
    this.warning.hidden = !problem;
  }
}
