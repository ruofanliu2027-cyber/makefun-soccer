// Takes the game's screenshots with headless Chromium over CDP. This Chromium build
// refuses one-shot --screenshot, so the script drives it through the DevTools protocol:
// navigate to the game as a file:// URL, wait for window.__shotReady, capture a JPEG.
//
// Usage: node shots-capture.mjs   (writes screenshots/1-play.jpg ... 4-fulltime.jpg)
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const CHROME = '/opt/meta-chromium/chrome';
const here = dirname(fileURLToPath(import.meta.url));

// This Chromium build refuses to start without a WebGL domain policy; the game
// uses no WebGL, so an allow-all-origins policy file satisfies the startup check.
const policy = 'hatch-webgl-all-origins-v1\n';
writeFileSync('/tmp/webgl-policy.txt', policy);
const policySha = createHash('sha256').update(policy).digest('hex');
const shots = [
  { name: '1-play.jpg', query: '?shot=play&seed=7' },
  { name: '2-title.jpg', query: '?shot=start&seed=7' },
  { name: '3-goal.jpg', query: '?shot=goal&seed=7' },
  { name: '4-fulltime.jpg', query: '?shot=end&seed=7' },
];

const PORT = 9223;
const chrome = spawn(CHROME, [
  '--headless=new', '--no-sandbox', '--disable-gpu',
  `--remote-debugging-port=${PORT}`, '--allow-file-access-from-files',
  '--hatch-webgl-allowed-domains-file=/tmp/webgl-policy.txt',
  `--hatch-webgl-allowed-domains-sha256=${policySha}`,
  '--window-size=1280,800', '--user-data-dir=/tmp/chrome-soccer-shots', 'about:blank',
], { stdio: 'ignore' });

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function getTarget() {
  for (let i = 0; i < 40; i += 1) {
    try {
      const res = await fetch(`http://127.0.0.1:${PORT}/json/list`);
      const targets = await res.json();
      const page = targets.find((t) => t.type === 'page');
      if (page) return page;
    } catch {
      // Chrome is still starting.
    }
    await sleep(250);
  }
  throw new Error('Chromium DevTools did not come up');
}

async function capture(target, query, name) {
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.onopen = resolve;
    ws.onerror = reject;
  });
  let id = 0;
  const pending = new Map();
  const errors = [];
  ws.onmessage = (event) => {
    const message = JSON.parse(event.data);
    if (message.id && pending.has(message.id)) {
      pending.get(message.id)(message);
      pending.delete(message.id);
    } else if (message.method === 'Runtime.exceptionThrown') {
      errors.push(message.params.exceptionDetails?.exception?.description ?? message.params.exceptionDetails?.text ?? 'exception');
    } else if (message.method === 'Runtime.consoleAPICalled' && message.params.type === 'error') {
      errors.push(message.params.args.map((a) => a.value ?? a.description ?? '').join(' '));
    }
  };
  function send(method, params = {}) {
    const messageId = ++id;
    ws.send(JSON.stringify({ id: messageId, method, params }));
    return new Promise((resolve) => pending.set(messageId, resolve));
  }
  await send('Page.enable');
  await send('Runtime.enable');
  const url = `file://${join(here, 'game', 'index.html')}${query}`;
  await send('Page.navigate', { url });
  let ready = false;
  for (let i = 0; i < 60; i += 1) {
    await sleep(250);
    const result = await send('Runtime.evaluate', { expression: 'window.__shotReady === true', returnByValue: true });
    if (result.result?.result?.value) {
      ready = true;
      break;
    }
  }
  if (!ready) throw new Error(`shot ${name} never became ready`);
  const shot = await send('Page.captureScreenshot', { format: 'jpeg', quality: 82 });
  const data = Buffer.from(shot.result.data, 'base64');
  writeFileSync(join(here, 'screenshots', name), data);
  console.log(`${name}: ${data.length} bytes${errors.length ? ` — page errors: ${errors.join(' | ')}` : ''}`);
  ws.close();
}

try {
  const target = await getTarget();
  for (const shot of shots) await capture(target, shot.query, shot.name);
  console.log('all screenshots taken');
} finally {
  chrome.kill();
}
