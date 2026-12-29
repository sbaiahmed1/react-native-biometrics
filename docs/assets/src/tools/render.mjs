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
import { pathToFileURL } from 'node:url';

const args = process.argv.slice(2);
const option = (name, fallback) => {
  const at = args.indexOf(`--${name}`);
  return at === -1 ? fallback : args.splice(at, 2)[1];
};
// An option at the end of the line has no value. It becomes an empty text,
// which the checks below refuse.
const [width, height] = (option('size', '1920x1080') ?? '').split('x').map(Number);
const fps = Number(option('fps', '30') ?? '');
const [page, captures, out, ...preview] = args;
const usage = (problem) => {
  console.error(`${problem}\nUsage: node render.mjs <page.html> <captures folder> <output folder> [--size WxH] [--fps N] [times...]`);
  process.exit(1);
};
if (!page || !captures || !out) usage('The page, the captures folder and the output folder are needed.');
// A number that is not one would give a film of no frames, which looks like
// a render that worked.
const whole = (value) => Number.isInteger(value) && value > 0 && value <= 16384;
if (!whole(width) || !whole(height)) usage('--size takes a width and a height in pixels, such as 1920x1080.');
if (!Number.isFinite(fps) || fps < 1 || fps > 240) usage('--fps takes a number of frames a second, from 1 to 240.');
if (preview.some((time) => time.trim() === '' || !Number.isFinite(Number(time)) || Number(time) < 0)) {
  usage('Each time of a preview is a number of seconds, such as 1.5.');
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
chrome.once('error', (error) => {
  console.error(`Could not start Chrome at ${CHROME}: ${error.message}`);
  process.exit(1);
});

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

// How long Chrome may take to answer one command.
const DEADLINE = 60_000;
// The pictures of the page that did not load. The page itself goes on without
// them, so the render asks before it takes each frame.
const MISSING = `JSON.stringify([...document.images]
  .filter((image) => image.getAttribute('src') && !(image.complete && image.naturalWidth > 0))
  .map((image) => image.src))`;

try {
  const socket = new WebSocket(await target());
  await new Promise((done, failed) => {
    socket.addEventListener('open', done, { once: true });
    socket.addEventListener('error', () => failed(new Error('Could not connect to Chrome')), { once: true });
    socket.addEventListener('close', () => failed(new Error('Chrome closed the connection before it opened')), { once: true });
  });

  let id = 0;
  const pending = new Map();
  // A command whose answer can no longer come is rejected, so the render ends
  // and closes Chrome. It does not wait forever.
  const drop = (reason) => {
    for (const command of pending.values()) command.failed(new Error(reason));
    pending.clear();
  };
  socket.addEventListener('close', () => drop('Chrome closed the connection'));
  socket.addEventListener('error', () => drop('The connection to Chrome failed'));
  socket.addEventListener('message', ({ data }) => {
    const message = JSON.parse(data);
    const command = pending.get(message.id);
    // A message without a command that waits for it is an event of the page.
    if (!command) return;
    pending.delete(message.id);
    if (message.error) command.failed(new Error(`${command.method}: ${message.error.message}`));
    else command.done(message);
  });
  const send = (method, params = {}) =>
    new Promise((done, failed) => {
      if (socket.readyState !== WebSocket.OPEN) {
        failed(new Error(`The connection to Chrome is closed, so ${method} was not sent`));
        return;
      }
      const key = ++id;
      const timer = setTimeout(() => {
        pending.delete(key);
        failed(new Error(`Chrome did not answer ${method} within ${DEADLINE / 1000} s`));
      }, DEADLINE);
      const settle = (settled) => (value) => {
        clearTimeout(timer);
        settled(value);
      };
      pending.set(key, { method, done: settle(done), failed: settle(failed) });
      socket.send(JSON.stringify({ id: key, method, params }));
    });

  // A folder name may hold a # or a ?, which a URL written by hand would read
  // as the start of a fragment or of the query.
  const url = pathToFileURL(resolve(page));
  url.searchParams.set('frames', resolve(captures));

  await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: url.href });
  await new Promise((done) => setTimeout(done, 1500));
  const { result } = await send('Runtime.evaluate', { expression: 'window.DURATION', returnByValue: true });
  const duration = result.result.value;
  if (typeof duration !== 'number' || !Number.isFinite(duration) || duration <= 0) {
    throw new Error('The page does not define window.DURATION as a number of seconds');
  }

  // The page sets the duration. The number of frames is checked before the
  // list of times is made, so a page that is wrong cannot fill the memory.
  const frameCount = Math.round(duration * fps);
  if (!preview.length && (!Number.isSafeInteger(frameCount) || frameCount < 1 || frameCount > 1_000_000)) {
    throw new Error(`${duration} s at ${fps} frames a second gives ${frameCount} frames: it takes 1 to 1000000`);
  }
  const times = preview.length
    ? preview.map(Number)
    : Array.from({ length: frameCount }, (_, frame) => frame / fps);
  for (const [index, time] of times.entries()) {
    const drawn = await send('Runtime.evaluate', { expression: `setTime(${time})`, awaitPromise: true });
    if (drawn.result?.exceptionDetails) throw new Error(JSON.stringify(drawn.result.exceptionDetails).slice(0, 600));
    const missing = await send('Runtime.evaluate', { expression: MISSING, returnByValue: true });
    const pictures = JSON.parse(missing.result.result.value);
    if (pictures.length) throw new Error(`At ${time} s these pictures did not load: ${pictures.join(', ')}`);
    const shot = await send('Page.captureScreenshot', { format: 'png' });
    const name = preview.length ? `preview-${time}.png` : `${String(index).padStart(5, '0')}.png`;
    writeFileSync(join(out, name), Buffer.from(shot.result.data, 'base64'));
  }
  console.log(`${times.length} frames at ${width}x${height}, ${preview.length ? 'preview' : `${fps} fps, ${duration} s`}`);
  socket.close();
} finally {
  chrome.kill();
}
