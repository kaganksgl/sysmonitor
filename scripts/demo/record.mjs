// Records docs/demo.webp and docs/demo.tr.webp: the real interface with made-up sample data.
//   npm install --no-save sharp
//   node scripts/demo/record.mjs [en|tr] [folder for single frames]
// Needs Microsoft Edge. To watch it by hand, run `npm run dev` and open /scripts/demo/stage.html.
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import { createServer } from "vite";

const EDGE = "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
const [WIDTH, HEIGHT, SCALE, FRAME] = [680, 420, 2, 50];
/** Browsers per language, and how many frames each photographs (the last one takes the rest) */
const [PARTS, SHARE] = [3, 150];
const [only, framesDir] = process.argv.slice(2);

const pause = (ms) => new Promise((done) => setTimeout(done, ms));
const server = await (await createServer({ server: { port: 1430 }, logLevel: "error" })).listen();
try {
  await Promise.all((only ? [only] : ["en", "tr"]).map(make));
} finally {
  await server.close();
}

/**
 * Taking a picture is the slow part, so several browsers play the same story at once and each
 * photographs its own share. The story runs on its own clock, so the parts fit together.
 */
async function make(lang) {
  const parts = await Promise.all(
    Array.from({ length: PARTS }, (_, i) =>
      withBrowser((page) => record(page, lang, i * SHARE, i + 1 < PARTS ? (i + 1) * SHARE : Infinity)),
    ),
  );
  const frames = [];
  for (const data of parts.flat()) {
    const last = frames.at(-1);
    if (last?.data === data) last.delay += FRAME;
    else frames.push({ data, delay: FRAME });
  }
  if (framesDir) {
    mkdirSync(framesDir, { recursive: true });
    frames.forEach(({ data }, i) =>
      writeFileSync(join(framesDir, `${lang}-${String(i).padStart(3, "0")}.png`), data, "base64"),
    );
  }
  const image = await encode(frames);
  const file = `docs/demo${lang === "en" ? "" : `.${lang}`}.webp`;
  writeFileSync(file, image);
  const seconds = (parts.flat().length * FRAME) / 1000;
  console.log(file, `${Math.round(image.length / 1024)} KB, ${frames.length} frames, ${seconds} s`);
}

async function withBrowser(use) {
  const profile = mkdtempSync(join(tmpdir(), "sysmonitor-demo-"));
  const edge = spawn(EDGE, [
    "--headless=new",
    "--remote-debugging-port=0",
    `--user-data-dir=${profile}`,
    "--no-first-run",
    "--hide-scrollbars",
    "about:blank",
  ]);
  try {
    const page = await connect(profile);
    const result = await use(page);
    await page.send("Browser.close");
    return result;
  } finally {
    edge.kill();
    await pause(1000);
    rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 });
  }
}

/** Plays the whole story and returns the pictures of frames `from` up to `to` */
async function record(page, lang, from, to) {
  await page.send("Page.enable");
  await page.send("Emulation.setDeviceMetricsOverride", {
    width: WIDTH,
    height: HEIGHT,
    deviceScaleFactor: SCALE,
    mobile: false,
  });
  await page.send("Emulation.setEmulatedMedia", {
    features: [{ name: "prefers-reduced-motion", value: "no-preference" }],
  });
  const { port } = server.httpServer.address();
  await page.send("Page.navigate", { url: `http://localhost:${port}/scripts/demo/stage.html?lang=${lang}` });
  for (let i = 0; (await page.evaluate("document.title")) !== "ready"; i++) {
    if (i > 100) throw new Error("the stage did not start");
    await pause(200);
  }

  const pictures = [];
  for (let frame = 0; frame < to; frame++) {
    const { x, y, click, done } = await page.evaluate("stage.next()");
    if (done) break;
    const mouse = (type, extra) => page.send("Input.dispatchMouseEvent", { type, x, y, ...extra });
    await mouse("mouseMoved");
    if (click) {
      await mouse("mousePressed", { button: "left", clickCount: 1 });
      await mouse("mouseReleased", { button: "left", clickCount: 1 });
    }
    await page.evaluate("stage.settle()");
    if (frame < from) continue;
    const { data } = await page.send("Page.captureScreenshot", { format: "png", optimizeForSpeed: true });
    pictures.push(data);
  }
  return pictures;
}

function encode(frames) {
  const images = frames.map(({ data }) => Buffer.from(data, "base64"));
  return sharp(images, { join: { animated: true }, limitInputPixels: false })
    .webp({ quality: 85, effort: 2, loop: 0, delay: frames.map((f) => f.delay) })
    .toBuffer();
}

/** A minimal DevTools client for the browser's first tab */
async function connect(profile) {
  let target;
  for (let i = 0; !target; i++) {
    if (i > 50) throw new Error("Edge did not start");
    await pause(200);
    try {
      const [port] = readFileSync(join(profile, "DevToolsActivePort"), "utf8").split("\n");
      const tabs = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
      target = tabs.find((tab) => tab.type === "page");
    } catch {
      /* not ready yet */
    }
  }
  const socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((done) => (socket.onopen = done));
  const waiting = new Map();
  let id = 0;
  socket.onmessage = ({ data }) => {
    const { id: answered, result, error } = JSON.parse(data);
    const call = waiting.get(answered);
    waiting.delete(answered);
    if (error) call?.reject(new Error(error.message));
    else call?.resolve(result);
  };
  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      waiting.set(++id, { resolve, reject });
      socket.send(JSON.stringify({ id, method, params }));
    });
  return {
    send,
    async evaluate(expression) {
      const { result, exceptionDetails } = await send("Runtime.evaluate", {
        expression,
        awaitPromise: true,
        returnByValue: true,
      });
      if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
      return result.value;
    },
  };
}
