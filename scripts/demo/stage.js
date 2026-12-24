// The demo's story. The recorder calls stage.next() and stage.settle() once per frame.
import "@fontsource-variable/oxanium/wght.css";

import { version } from "../../package.json";

const FRAME = 50;
const TEXTS = {
  en: [
    ["Your PC at a glance", "CPU, memory, disk, network, GPU and battery, live on your desktop"],
    ["A page for each part", "Graphs, details and the programs using the most CPU and memory"],
    ["16 colour themes", "Plus transparency, blur, four sizes and your choice of cards"],
    ["Your own colours", "Pick a background and two accents"],
    ["Mini mode", "Everything in a single line"],
  ],
  tr: [
    ["Bilgisayarın tek bakışta", "CPU, RAM, disk, ağ, GPU ve pil, masaüstünde canlı"],
    ["Her bölüme ayrı sayfa", "Grafikler, ayrıntılar ve en çok kaynak kullanan programlar"],
    ["16 renk teması", "Saydamlık, blur, dört boyut ve kart seçimi de ayarlanır"],
    ["Kendi renklerin", "Bir zemin ve iki vurgu rengi seç"],
    ["Mini mod", "Her şey tek satırda"],
  ],
};
const texts = TEXTS[new URLSearchParams(location.search).get("lang") ?? "en"];

const $ = (selector) => document.querySelector(selector);
const frame = $("iframe");
const pointer = { x: 700, y: 330 };
let ring = 1;
let widget;

const nav = (index) => () => widget.document.querySelectorAll(".nav-btn")[index];
const inWidget = (selector) => () => widget.document.querySelector(selector);
const swatch = (index) => () => widget.document.querySelectorAll(".swatch")[index];

function* story() {
  yield* wait(1300);
  yield* click(inWidget(".card"), 800);
  yield* caption(1);
  yield* wait(300);
  yield* move(inWidget(".page-body:not([hidden]) .graph"), 500, 0.25);
  yield* move(inWidget(".page-body:not([hidden]) .graph"), 1200, 0.8);
  yield* wait(200);
  yield* click(nav(4), 500);
  yield* wait(1300);
  yield* click(nav(0), 500);
  yield* click(inWidget(".icon-btn:not(.mode-btn)"), 600);
  yield* caption(2);
  yield* wait(400);
  yield* click(swatch(10), 500);
  yield* wait(350);
  yield* click(swatch(12), 350);
  yield* wait(350);
  yield* click(inWidget(".settings .text-btn"), 500);
  yield* wait(500);
  // ember, gold, matrix, snow and lavender
  for (const index of [13, 14, 11, 0, 2]) {
    swatch(index)().click();
    yield* wait(550);
  }
  yield* click(inWidget(".icon-btn:not(.mode-btn)"), 500);
  yield* caption(3);
  yield* click(inWidget(".swatch.is-custom"), 450);
  yield* wait(250);
  yield* pick(0, ["#141a30", "#0e2030", "#08222c"]);
  yield* pick(1, ["#d070d0", "#f07088", "#ff8a4c"]);
  yield* pick(2, ["#a0a0ff", "#50c8f0", "#40f0c8"]);
  yield* wait(300);
  yield* click(inWidget(".settings .text-btn"), 500);
  yield* wait(1000);
  yield* click(inWidget(".mode-btn"), 600);
  yield* caption(4);
  yield* wait(1700);
  yield* click(inWidget(".mode-btn"), 500);
  swatch(9)().click();
  yield* move({ x: 700, y: 330 }, 500);
  yield* caption(0);
  yield* wait(900);
}

/** The colour picker is a separate window that can't be recorded; this shows what choosing does */
function* pick(index, colours) {
  const input = widget.document.querySelectorAll(".color-input")[index];
  yield* move(() => input, 300);
  ring = 0;
  for (const colour of colours) {
    input.value = colour;
    input.dispatchEvent(new widget.Event("input"));
    yield* wait(150);
  }
}

function* wait(ms) {
  for (let t = 0; t < ms; t += FRAME) yield {};
}

/** `at` is how far across the element to point */
function* move(target, ms, at = 0.5) {
  const from = { ...pointer };
  const to = typeof target === "function" ? center(target(), at) : target;
  for (let t = FRAME; t <= ms; t += FRAME) {
    const k = 0.5 - Math.cos((Math.PI * t) / ms) / 2;
    pointer.x = from.x + (to.x - from.x) * k;
    pointer.y = from.y + (to.y - from.y) * k;
    yield {};
  }
}

function* click(target, ms) {
  yield* move(target, ms);
  ring = 0;
  yield { click: true };
}

function* caption(index) {
  $(".text").style.opacity = 0;
  yield* wait(200);
  setCaption(index);
}

function setCaption(index) {
  $("h1").textContent = texts[index][0];
  $("p").textContent = texts[index][1];
  $(".text").style.opacity = 1;
}

function center(el, at) {
  const outer = frame.getBoundingClientRect();
  const box = el.getBoundingClientRect();
  return { x: outer.left + box.left + box.width * at, y: outer.top + box.top + box.height / 2 };
}

const painted = () => new Promise((done) => requestAnimationFrame(done));

/** CSS transitions follow the recording's clock, however long a screenshot takes */
const progress = new WeakMap();
function stepTransitions(ms) {
  for (const doc of [document, widget.document]) {
    for (const animation of doc.getAnimations()) {
      const time = (progress.get(animation) ?? 0) + ms;
      progress.set(animation, time);
      if (time >= animation.effect.getComputedTiming().endTime) animation.finish();
      else {
        animation.pause();
        animation.currentTime = time;
      }
    }
  }
}

const steps = story();
window.stage = {
  next() {
    const { value, done } = steps.next();
    return { ...pointer, click: false, ...value, done };
  },
  async settle() {
    widget.demo.advance(FRAME);
    // The backdrop and the caption line take the widget's colours
    const colours = widget.getComputedStyle(widget.document.documentElement);
    for (const name of ["--accent", "--accent-2"]) {
      document.documentElement.style.setProperty(name, colours.getPropertyValue(name));
    }
    $("#pointer").style.transform = `translate(${pointer.x}px, ${pointer.y}px)`;
    ring = Math.min(1, ring + FRAME / 400);
    $("#ring").style.transform = `translate(${pointer.x}px, ${pointer.y}px) scale(${0.3 + 0.7 * ring})`;
    $("#ring").style.opacity = 0.9 * (1 - ring);
    await painted();
    stepTransitions(FRAME);
    await painted();
  },
};

const page = await (await fetch("/")).text();
frame.srcdoc = page.replace("<head>", '<head><script src="/scripts/demo/mock.js"></script>');
await new Promise((done) => (frame.onload = done));
widget = frame.contentWindow;
widget.demo.version = version;
widget.demo.onResize = () => {
  frame.style.width = `${widget.demo.size.width}px`;
  frame.style.height = `${widget.demo.size.height}px`;
};
widget.demo.onResize();
setCaption(0);
await document.fonts.ready;
await widget.document.fonts.ready;
await painted();
widget.demo.warmUp();
for (let i = 0; i < 10; i++) await stage.settle();
document.title = "ready";
