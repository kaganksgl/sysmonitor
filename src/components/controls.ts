// Ayarlar panelinde kullanılan denetimler. Klavyeyle de kullanılabilirler:
// seçenek gruplarında ok tuşları seçimi değiştirir (WAI-ARIA radio group).

import { h } from "../utils/dom";

export interface Option<T> {
  value: T;
  label: string;
}

/** Tek seçimli düğme grubu */
export class RadioGroup<T extends string | number> {
  readonly el: HTMLDivElement;
  private buttons: HTMLButtonElement[];

  constructor(
    label: string,
    private options: Option<T>[],
    private onSelect: (value: T) => void,
    classes: { group: string; item: string } = { group: "segmented", item: "segment" },
    decorate?: (button: HTMLButtonElement, option: Option<T>) => void,
  ) {
    this.buttons = options.map((option, index) => {
      const button = h("button", { class: classes.item, attrs: { type: "button", role: "radio" } });
      if (decorate) decorate(button, option);
      else button.textContent = option.label;
      button.addEventListener("click", () => this.onSelect(option.value));
      button.addEventListener("keydown", (e) => this.onKeyDown(e, index));
      return button;
    });
    this.el = h(
      "div",
      { class: classes.group, attrs: { role: "radiogroup", "aria-label": label } },
      this.buttons,
    );
    this.el.style.setProperty("--count", String(options.length));
  }

  set(value: T): void {
    const selected = Math.max(
      this.options.findIndex((option) => option.value === value),
      0,
    );
    this.buttons.forEach((button, i) => {
      const active = this.options[i].value === value;
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-checked", String(active));
      // Grup Tab ile tek durak sayılır; içinde ok tuşlarıyla gezilir
      button.tabIndex = i === selected ? 0 : -1;
    });
  }

  private onKeyDown(event: KeyboardEvent, index: number): void {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const next = (index + step + this.options.length) % this.options.length;
    this.buttons[next].focus();
    this.onSelect(this.options[next].value);
  }
}

/** Çok seçimli düğme grubu. En az bir seçenek seçili kalır. */
export class CheckGroup<T extends string> {
  readonly el: HTMLDivElement;
  private buttons = new Map<T, HTMLButtonElement>();
  private selected: T[] = [];

  constructor(
    label: string,
    private options: Option<T>[],
    private onChange: (values: T[]) => void,
  ) {
    this.el = h("div", { class: "chips", attrs: { role: "group", "aria-label": label } });
    for (const { value, label: text } of options) {
      const button = h("button", { class: "chip", text, attrs: { type: "button" } });
      button.addEventListener("click", () => this.toggle(value));
      this.buttons.set(value, button);
      this.el.append(button);
    }
  }

  set(values: T[]): void {
    this.selected = values;
    for (const [value, button] of this.buttons) {
      const active = values.includes(value);
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-pressed", String(active));
    }
  }

  private toggle(value: T): void {
    const next = this.options
      .map((option) => option.value)
      .filter((v) => (v === value ? !this.selected.includes(v) : this.selected.includes(v)));
    if (next.length > 0) this.onChange(next);
  }
}

/** Etiketli açma/kapama anahtarı */
export class Toggle {
  readonly el: HTMLLabelElement;
  private input: HTMLInputElement;

  constructor(label: string, onChange: (checked: boolean) => void, hint = "") {
    this.input = h("input", { class: "switch", attrs: { type: "checkbox", role: "switch" } });
    this.input.addEventListener("change", () => onChange(this.input.checked));
    this.el = h("label", { class: "setting setting-line setting-toggle" }, [
      h("span", {}, [
        h("span", { class: "setting-label", text: label }),
        ...(hint ? [h("span", { class: "setting-hint", text: hint })] : []),
      ]),
      this.input,
    ]);
  }

  set(checked: boolean): void {
    this.input.checked = checked;
  }
}
