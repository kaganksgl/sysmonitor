type Child = Node | string;

interface Props {
  class?: string;
  text?: string;
  attrs?: Record<string, string>;
}

/** Kısa yoldan element oluşturur: h("div", { class: "card" }, [h("span", { text: "CPU" })]) */
export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Props = {},
  children: Child[] = [],
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  if (props.class) el.className = props.class;
  if (props.text !== undefined) el.textContent = props.text;
  for (const [name, value] of Object.entries(props.attrs ?? {})) el.setAttribute(name, value);
  el.append(...children);
  return el;
}

/** Metin değiştiyse günceller (gereksiz DOM yazımını önler). */
export function setText(el: Element, text: string): void {
  if (el.textContent !== text) el.textContent = text;
}

/**
 * Bir listeyi anahtar üzerinden günceller: yeni öğeler için satır oluşturur,
 * kaybolanları siler, var olanları yerinde günceller. Böylece her saniye
 * DOM baştan kurulmaz.
 */
export function syncList<T, R extends { el: HTMLElement; update(item: T, context: C): void }, C = undefined>(
  container: HTMLElement,
  rows: Map<string, R>,
  items: T[],
  key: (item: T) => string,
  create: (item: T) => R,
  ...[context]: C extends undefined ? [] : [context: C]
): void {
  const seen = new Set<string>();
  items.forEach((item, i) => {
    const k = key(item);
    seen.add(k);
    let row = rows.get(k);
    if (!row) {
      row = create(item);
      rows.set(k, row);
    }
    row.update(item, context as C);
    if (container.children[i] !== row.el) container.insertBefore(row.el, container.children[i] ?? null);
  });
  for (const [k, row] of rows) {
    if (!seen.has(k)) {
      row.el.remove();
      rows.delete(k);
    }
  }
}
