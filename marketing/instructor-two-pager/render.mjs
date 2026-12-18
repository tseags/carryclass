import { spawn } from "node:child_process";
import { mkdir, writeFile, rm } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url));
const chrome = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const port = 9335;
const profile = "/tmp/ccw-two-pager-chrome";

function cdp(ws) {
  let id = 0;
  const pending = new Map();
  ws.addEventListener("message", (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(msg.error.message || "cdp error"));
      else resolve(msg.result);
    }
  });
  return (method, params = {}, sessionId) =>
    new Promise((resolve, reject) => {
      const msgId = ++id;
      pending.set(msgId, { resolve, reject });
      const payload = { id: msgId, method, params };
      if (sessionId) payload.sessionId = sessionId;
      ws.send(JSON.stringify(payload));
    });
}

async function waitFor(url) {
  for (let i = 0; i < 50; i++) {
    try {
      const res = await fetch(url);
      if (res.ok) return await res.json();
    } catch {}
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error("Chrome did not open a debugging port");
}

await rm(profile, { recursive: true, force: true });
await mkdir(root, { recursive: true });

const child = spawn(chrome, [
  "--headless=new", "--disable-gpu", "--hide-scrollbars", "--no-first-run",
  "--no-default-browser-check", "--allow-file-access-from-files",
  `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, "about:blank",
], { stdio: "ignore" });

try {
  const version = await waitFor(`http://127.0.0.1:${port}/json/version`);
  const browser = new WebSocket(version.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    browser.addEventListener("open", resolve);
    browser.addEventListener("error", reject);
  });
  const send = cdp(browser);
  const { targetId } = await send("Target.createTarget", { url: "about:blank" });
  const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
  await send("Page.enable", {}, sessionId);
  // 11in x 8.5in at 96 CSS px/in = 1056 x 816, rendered at 2x
  await send("Emulation.setDeviceMetricsOverride",
    { width: 1056, height: 816, deviceScaleFactor: 2, mobile: false }, sessionId);

  const file = `file://${path.join(root, "index.html")}`;
  await send("Page.navigate", { url: file }, sessionId);
  await send("Runtime.evaluate", { expression: "document.fonts.ready", awaitPromise: true }, sessionId);
  await new Promise((r) => setTimeout(r, 400));

  // PNG previews: one clip per page
  for (const [i, name] of ["page-1.png", "page-2.png"].entries()) {
    const { data } = await send("Page.captureScreenshot", {
      format: "png",
      captureBeyondViewport: true,
      clip: { x: 0, y: i * 816, width: 1056, height: 816, scale: 1 },
    }, sessionId);
    await writeFile(path.join(root, name), Buffer.from(data, "base64"));
    console.log("wrote", name);
  }

  const pdf = await send("Page.printToPDF", {
    landscape: true,
    printBackground: true,
    paperWidth: 11,
    paperHeight: 8.5,
    marginTop: 0, marginBottom: 0, marginLeft: 0, marginRight: 0,
    scale: 1,
    preferCSSPageSize: true,
  }, sessionId);
  const pdfPath = path.join(root, "CarryClass-Instructor-TwoPager.pdf");
  await writeFile(pdfPath, Buffer.from(pdf.data, "base64"));
  console.log("wrote", pdfPath);

  browser.close();
} finally {
  child.kill();
}
