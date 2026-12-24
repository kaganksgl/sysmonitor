import { t } from "../i18n";
import { HISTORY_LENGTH, type Sample } from "../services/history";
import { h, setText } from "../utils/dom";

const SVG = "http://www.w3.org/2000/svg";
/** Çizim alanı: yatayda bir ölçüm = 1 birim, dikeyde 0–100. CSS ile kutuya esnetilir. */
const WIDTH = HISTORY_LENGTH - 1;
const HEIGHT = 100;

interface GraphOptions {
  /** Dikey eksenin üst sınırı. Verilmezse en yüksek değere göre ayarlanır. */
  max?: number;
  /** Ölçekli grafiklerde sınırın inebileceği en küçük değer; boştaki küçük oynamalar dev görünmesin */
  minScale?: number;
  /** Verilirse fareyle üzerine gelince o andaki değer yazılır */
  format?: (value: number) => string;
  class?: string;
}

let fadeCount = 0;

/** Alanın aşağı doğru sönen dolgusu; renkleri CSS'ten gelir (.graph-fade) */
function createFade(): SVGLinearGradientElement {
  const gradient = document.createElementNS(SVG, "linearGradient");
  gradient.id = `graph-fade-${fadeCount++}`;
  gradient.setAttribute("class", "graph-fade");
  for (const [name, value] of Object.entries({ x1: "0", y1: "0", x2: "0", y2: "1" })) {
    gradient.setAttribute(name, value);
  }
  for (const offset of ["0", "1"]) {
    const stop = document.createElementNS(SVG, "stop");
    stop.setAttribute("offset", offset);
    gradient.append(stop);
  }
  return gradient;
}

/** Son ölçümlerin alan grafiği. Yeni değerler sağdan girer. */
export class Graph {
  readonly el: HTMLDivElement;
  private area = document.createElementNS(SVG, "path");
  private line = document.createElementNS(SVG, "path");
  private cursor = h("span", { class: "graph-cursor" });
  private readout = h("span", { class: "graph-readout" });
  private samples: readonly Sample[] = [];
  private pointer: number | null = null;

  constructor(private options: GraphOptions = {}) {
    const svg = document.createElementNS(SVG, "svg");
    svg.setAttribute("viewBox", `0 0 ${WIDTH} ${HEIGHT}`);
    svg.setAttribute("preserveAspectRatio", "none");
    svg.setAttribute("aria-hidden", "true");
    const gradient = createFade();
    this.area.setAttribute("class", "graph-area");
    this.area.setAttribute("fill", `url(#${gradient.id})`);
    this.line.setAttribute("class", "graph-line");
    svg.append(gradient, this.area, this.line);

    this.el = h("div", { class: `graph ${options.class ?? ""}`.trim() });
    this.el.append(svg);
    if (options.format) {
      this.cursor.hidden = this.readout.hidden = true;
      this.el.append(this.cursor, this.readout);
      this.el.addEventListener("pointermove", (e) => {
        const box = this.el.getBoundingClientRect();
        this.pointer = Math.round(((e.clientX - box.left) / box.width) * WIDTH);
        this.updateReadout();
      });
      this.el.addEventListener("pointerleave", () => {
        this.pointer = null;
        this.updateReadout();
      });
    }
  }

  update(samples: readonly Sample[]): void {
    this.samples = samples;
    const { max, minScale = 0 } = this.options;
    const top = max ?? Math.max(minScale, ...samples.map((s) => s.value));
    const offset = HISTORY_LENGTH - samples.length;
    const points = samples.map((s, i) => {
      const y = HEIGHT - (top > 0 ? Math.min(s.value / top, 1) * HEIGHT : 0);
      return `${offset + i} ${y.toFixed(1)}`;
    });
    const line = points.length > 1 ? `M${points.join("L")}` : "";
    this.line.setAttribute("d", line);
    this.area.setAttribute("d", line && `${line}L${WIDTH} ${HEIGHT}L${offset} ${HEIGHT}Z`);
    this.updateReadout();
  }

  private updateReadout(): void {
    const { format } = this.options;
    if (!format) return;
    const index = this.pointer === null ? -1 : this.pointer - (HISTORY_LENGTH - this.samples.length);
    const sample = this.samples[index];
    this.cursor.hidden = this.readout.hidden = !sample;
    if (!sample || this.pointer === null) return;

    const seconds = Math.round((this.samples[this.samples.length - 1].time - sample.time) / 1000);
    setText(this.readout, `${format(sample.value)} · ${t.secondsAgo(seconds)}`);
    this.cursor.style.left = `${(this.pointer / WIDTH) * 100}%`;
    // Yazı imlecin altında kalmasın
    this.readout.classList.toggle("is-left", this.pointer > WIDTH / 2);
  }
}
