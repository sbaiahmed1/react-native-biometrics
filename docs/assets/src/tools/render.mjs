// Renders a film page frame by frame with headless Chrome.
//
//   node render.mjs <page.html> <captures folder> <output folder> [--size 1920x1080] [--fps 30] [times...]
//
// The page must define `window.setTime(seconds)`, which draws one frame and
// returns a promise, and `window.DURATION` in seconds. It reads the captures
// folder from its `frames` query parameter.
//
// With times after the options, it writes one `preview-<time>.png` per time
// and stops: use that to look at a few frames before a full render.
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const args = process.argv.slice(2);
const option = (name, fallback) => {
  const at = args.indexOf(`--${name}`);
  return at === -1 ? fallback : args.splice(at, 2)[1];
};
const [width, height] = option('size', '1920x1080').split('x').map(Number);
const fps = Number(option('fps', '30'));
const [page, captures, out, ...preview] = args;
if (!page || !captures || !out) {
  console.error('Usage: node render.mjs <page.html> <captures folder> <output folder> [--size WxH] [--fps N] [times...]');
  process.exit(1);
}

const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
mkdirSync(out, { recursive: true });

// Chrome takes a free port and writes it in its own profile folder. Reading
// the port from there means the render can only reach the browser it
// started, also when another Chrome is open for debugging.
const profile = join(resolve(out), '.chrome');
const portFile = join(profile, 'DevToolsActivePort');
rmSync(portFile, { force: true });

const chrome = spawn(
  CHROME,
  ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1',
    `--window-size=${width},${height}`, '--remote-debugging-port=0', '--allow-file-access-from-files',
    `--user-data-dir=${profile}`, 'about:blank'],
  { stdio: 'ignore' }
);

const target = async () => {
  for (let attempt = 0; attempt < 50; attempt++) {
    try {
      const port = Number(readFileSync(portFile, 'utf8').split('\n')[0]);
      const list = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
      const tab = list.find((entry) => entry.type === 'page');
      if (tab) return tab.webSocketDebuggerUrl;
    } catch {}
    await new Promise((done) => setTimeout(done, 200));
  }
  throw new Error('Chrome did not start');
};

try {
  const socket = new WebSocket(await target());
  await new Promise((done) => socket.addEventListener('open', done));
  let id = 0;
  const pending = new Map();
  socket.addEventListener('message', ({ data }) => {
    const message = JSON.parse(data);
    pending.get(message.id)?.(message);
    pending.delete(message.id);
  });
  const send = (method, params = {}) =>
    new Promise((done) => {
      pending.set(++id, done);
      socket.send(JSON.stringify({ id, method, params }));
    });

  await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: `file://${resolve(page)}?frames=${encodeURIComponent(resolve(captures))}` });
  await new Promise((done) => setTimeout(done, 1500));
  const { result } = await send('Runtime.evaluate', { expression: 'window.DURATION', returnByValue: true });
  const duration = result.result.value;
  if (typeof duration !== 'number') throw new Error('The page does not define window.DURATION');

  const times = preview.length
    ? preview.map(Number)
    : Array.from({ length: Math.round(duration * fps) }, (_, frame) => frame / fps);
  for (const [index, time] of times.entries()) {
    const drawn = await send('Runtime.evaluate', { expression: `setTime(${time})`, awaitPromise: true });
    if (drawn.result?.exceptionDetails) throw new Error(JSON.stringify(drawn.result.exceptionDetails).slice(0, 600));
    const shot = await send('Page.captureScreenshot', { format: 'png' });
    const name = preview.length ? `preview-${time}.png` : `${String(index).padStart(5, '0')}.png`;
    writeFileSync(join(out, name), Buffer.from(shot.result.data, 'base64'));
  }
  console.log(`${times.length} frames at ${width}x${height}, ${preview.length ? 'preview' : `${fps} fps, ${duration} s`}`);
  socket.close();
} finally {
  chrome.kill();
}
