import type { ProcessStats } from "../types/system";
import { h, setText } from "../utils/dom";
import { sectionTitle } from "./parts";

/** Rust'ın gönderdiği satır sayısı (src-tauri/src/monitoring/process.rs) */
const ROWS = 5;

/** En çok kaynak kullanan programlar. Satırlar baştan yer tutar; liste gelince sayfa zıplamaz. */
export class ProcessList {
  readonly el: HTMLElement;
  private rows = Array.from({ length: ROWS }, () => {
    const name = h("span", { class: "process-name", text: "–" });
    const count = h("span", { class: "process-count" });
    const value = h("span", { class: "kv-value" });
    return { name, count, value };
  });

  constructor(title: string) {
    this.el = h("section", { class: "process-list" }, [
      sectionTitle(title),
      h(
        "div",
        { class: "panel" },
        this.rows.map(({ name, count, value }) => h("div", { class: "kv" }, [name, count, value])),
      ),
    ]);
  }

  update(processes: ProcessStats[] | undefined, format: (process: ProcessStats) => string): void {
    if (!processes) return;
    this.rows.forEach((row, i) => {
      const process = processes[i];
      setText(row.name, process?.name ?? "–");
      row.name.title = process?.name ?? "";
      setText(row.count, process && process.count > 1 ? `×${process.count}` : "");
      setText(row.value, process ? format(process) : "");
    });
  }
}
