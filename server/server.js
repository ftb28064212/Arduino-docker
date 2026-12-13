// Arduino Sim Lab server: serves the web app and compiles sketches with arduino-cli.
// No dependencies besides Node.js itself.
import http from 'node:http';
import { createHash } from 'node:crypto';
import { execFile } from 'node:child_process';
import { promises as fs, createReadStream } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 8080;
const HOST = process.env.HOST || '0.0.0.0';
const STATIC_DIR = path.resolve(process.env.STATIC_DIR || path.join(here, '../web/dist'));
const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(here, '../data'));
const PROJECTS_DIR = path.join(DATA_DIR, 'projects');
const ARDUINO_CLI = process.env.ARDUINO_CLI || 'arduino-cli';
const COMPILE_TIMEOUT_MS = Number(process.env.COMPILE_TIMEOUT_MS) || 120_000;
const MAX_CONCURRENT = Number(process.env.COMPILE_CONCURRENCY) || 2;
const ALLOW_LIBRARY_INSTALL = process.env.ALLOW_LIBRARY_INSTALL !== 'false';
const ALLOWED_FQBNS = new Set([
  'arduino:avr:uno',
  'arduino:avr:nano',
  'ATTinyCore:avr:attinyx5:chip=85,clock=8internal',
  'ATTinyCore:avr:attinyx4:chip=84,clock=8internal,pinmapping=anew',
]);
const MAX_BODY = 2 * 1024 * 1024;
// Libraries pre-installed in the Docker image, and the folder arduino-cli compiles with
// (a volume, so that libraries installed from the UI survive container re-creation)
const BUNDLED_LIBRARIES = process.env.BUNDLED_LIBRARIES || '';
const USER_LIBRARIES = process.env.ARDUINO_DIRECTORIES_USER ? path.join(process.env.ARDUINO_DIRECTORIES_USER, 'libraries') : '';
const BUNDLED_MARKER = '.bundled-with-image';

// ------------------------------------------------------------------ helpers

function run(args, { timeout = COMPILE_TIMEOUT_MS, cwd } = {}) {
  return new Promise((resolve) => {
    execFile(ARDUINO_CLI, args, { timeout, cwd, maxBuffer: 16 * 1024 * 1024 }, (error, stdout, stderr) => {
      resolve({ code: error ? (error.code ?? 1) : 0, stdout: String(stdout), stderr: String(stderr), error });
    });
  });
}

// Simple semaphore so that a burst of compile requests doesn't overload the machine.
let active = 0;
const waiting = [];
async function withSlot(fn) {
  if (active >= MAX_CONCURRENT) await new Promise((r) => waiting.push(r));
  active++;
  try {
    return await fn();
  } finally {
    active--;
    waiting.shift()?.();
  }
}

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

async function readJson(req) {
  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY) throw new HttpError(413, 'Request body too large');
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
  } catch {
    throw new HttpError(400, 'Invalid JSON');
  }
}

function send(res, status, body) {
  const data = JSON.stringify(body);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(data);
}

// ------------------------------------------------------------------ compile

const cache = new Map(); // sha256 -> result (LRU)
const CACHE_SIZE = 64;

/** Parse gcc-style diagnostics that refer to the main sketch file. */
function parseDiagnostics(text) {
  const out = [];
  const re = /sketch\.ino:(\d+):(\d+):\s+(fatal error|error|warning|note):\s+(.*)/g;
  let m;
  while ((m = re.exec(text))) {
    out.push({
      line: Number(m[1]),
      column: Number(m[2]),
      severity: m[3] === 'fatal error' ? 'error' : m[3],
      message: m[4],
    });
  }
  return out;
}

async function compile(code, fqbn) {
  const key = createHash('sha256').update(`${fqbn}\0${code}`).digest('hex');
  if (cache.has(key)) {
    const hit = cache.get(key);
    cache.delete(key);
    cache.set(key, hit);
    return { ...hit, cached: true };
  }
  const result = await withSlot(async () => {
    const dir = await fs.mkdtemp(path.join(tmpdir(), 'sim-'));
    const sketchDir = path.join(dir, 'sketch');
    const outDir = path.join(dir, 'out');
    try {
      await fs.mkdir(sketchDir);
      await fs.writeFile(path.join(sketchDir, 'sketch.ino'), code);
      const r = await run(['compile', '--fqbn', fqbn, '--output-dir', outDir, '--no-color', '--warnings', 'default', sketchDir]);
      const output = `${r.stdout}\n${r.stderr}`.split(sketchDir + path.sep).join('').split(dir).join('').trim();
      if (r.code !== 0) {
        if (r.error?.code === 'ENOENT') {
          return { ok: false, output: `arduino-cli not found (${ARDUINO_CLI}). Run the server inside the Docker image.`, diagnostics: [] };
        }
        if (r.error?.killed) return { ok: false, output: `${output}\nCompilation timed out.`, diagnostics: parseDiagnostics(output) };
        return { ok: false, output, diagnostics: parseDiagnostics(output) };
      }
      const hex = await fs.readFile(path.join(outDir, 'sketch.ino.hex'), 'utf8');
      return { ok: true, hex, output, diagnostics: parseDiagnostics(output) };
    } finally {
      fs.rm(dir, { recursive: true, force: true }).catch(() => {});
    }
  });
  if (result.ok) {
    cache.set(key, result);
    if (cache.size > CACHE_SIZE) cache.delete(cache.keys().next().value);
  }
  return result;
}

// ------------------------------------------------------------------ projects

const safeProjectName = (name) => {
  const n = String(name ?? '').trim();
  if (!n || n.length > 100 || /[\/\\\0]/.test(n) || n.startsWith('.')) throw new HttpError(400, 'Invalid project name');
  return n;
};
const projectFile = (name) => path.join(PROJECTS_DIR, `${encodeURIComponent(name)}.json`);

async function listProjects() {
  await fs.mkdir(PROJECTS_DIR, { recursive: true });
  const files = (await fs.readdir(PROJECTS_DIR)).filter((f) => f.endsWith('.json'));
  const projects = await Promise.all(
    files.map(async (f) => {
      const stat = await fs.stat(path.join(PROJECTS_DIR, f));
      return { name: decodeURIComponent(f.slice(0, -5)), updated: stat.mtime.toISOString() };
    }),
  );
  return projects.sort((a, b) => b.updated.localeCompare(a.updated));
}

// ------------------------------------------------------------------ libraries

async function installedLibraries() {
  const r = await run(['lib', 'list', '--format', 'json'], { timeout: 30_000 });
  if (r.code !== 0) throw new HttpError(500, r.stderr || 'arduino-cli failed');
  const data = JSON.parse(r.stdout || '{}');
  const list = Array.isArray(data) ? data : (data.installed_libraries ?? []);
  return list
    .map((entry) => entry.library ?? entry)
    .map((l) => ({ name: l.name, version: l.version, sentence: l.sentence }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

async function searchLibraries(q) {
  const r = await run(['lib', 'search', '--format', 'json', '--omit-releases-details', q], { timeout: 60_000 });
  if (r.code !== 0) throw new HttpError(500, r.stderr || 'arduino-cli failed');
  const data = JSON.parse(r.stdout || '{}');
  return (data.libraries ?? []).slice(0, 25).map((l) => {
    const latest = l.latest ?? Object.values(l.releases ?? {}).at(-1) ?? {};
    return { name: l.name, version: latest.version ?? '', sentence: latest.sentence ?? '', author: latest.author ?? '' };
  });
}

// ------------------------------------------------------------------ static files

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

async function serveStatic(req, res, pathname) {
  let file = path.join(STATIC_DIR, decodeURIComponent(pathname));
  if (file !== STATIC_DIR && !file.startsWith(STATIC_DIR + path.sep)) throw new HttpError(403, 'Forbidden');
  let stat = await fs.stat(file).catch(() => null);
  if (!stat || stat.isDirectory()) {
    file = path.join(STATIC_DIR, 'index.html');
    stat = await fs.stat(file).catch(() => null);
    if (!stat) throw new HttpError(404, 'Web app not built. Run "npm run build" in web/.');
  }
  const ext = path.extname(file);
  res.writeHead(200, {
    'Content-Type': MIME[ext] ?? 'application/octet-stream',
    'Content-Length': stat.size,
    // Hashed assets never change; the page and version.json must always be fetched fresh
    'Cache-Control': pathname.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-store',
  });
  if (req.method === 'HEAD') return res.end();
  createReadStream(file).pipe(res);
}

// ------------------------------------------------------------------ router

async function handle(req, res) {
  const url = new URL(req.url, 'http://localhost');
  const p = url.pathname;

  if (!p.startsWith('/api/')) {
    if (req.method !== 'GET' && req.method !== 'HEAD') throw new HttpError(405, 'Method not allowed');
    return serveStatic(req, res, p);
  }

  if (p === '/api/health') return send(res, 200, { ok: true });

  if (p === '/api/compile' && req.method === 'POST') {
    const { code, fqbn = 'arduino:avr:uno' } = await readJson(req);
    if (typeof code !== 'string') throw new HttpError(400, '"code" must be a string');
    if (!ALLOWED_FQBNS.has(fqbn)) throw new HttpError(400, `Unsupported board: ${fqbn}`);
    return send(res, 200, await compile(code, fqbn));
  }

  if (p === '/api/projects' && req.method === 'GET') return send(res, 200, { projects: await listProjects() });

  const projectMatch = p.match(/^\/api\/projects\/(.+)$/);
  if (projectMatch) {
    const name = safeProjectName(decodeURIComponent(projectMatch[1]));
    const file = projectFile(name);
    if (req.method === 'GET') {
      const data = await fs.readFile(file, 'utf8').catch(() => null);
      if (!data) throw new HttpError(404, 'Project not found');
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(data);
    }
    if (req.method === 'PUT') {
      const body = await readJson(req);
      if (!Array.isArray(body.parts) || !Array.isArray(body.wires) || typeof body.code !== 'string') {
        throw new HttpError(400, 'Invalid project');
      }
      await fs.mkdir(PROJECTS_DIR, { recursive: true });
      await fs.writeFile(file, JSON.stringify({ ...body, name }, null, 2));
      return send(res, 200, { ok: true });
    }
    if (req.method === 'DELETE') {
      await fs.rm(file, { force: true });
      return send(res, 200, { ok: true });
    }
  }

  if (p === '/api/libraries' && req.method === 'GET') return send(res, 200, { libraries: await installedLibraries() });

  if (p === '/api/libraries/search' && req.method === 'GET') {
    const q = (url.searchParams.get('q') ?? '').trim().slice(0, 100);
    if (!q) return send(res, 200, { libraries: [] });
    return send(res, 200, { libraries: await searchLibraries(q) });
  }

  if (p === '/api/libraries/install' && req.method === 'POST') {
    if (!ALLOW_LIBRARY_INSTALL) throw new HttpError(403, 'Library installation is disabled on this server');
    const { name } = await readJson(req);
    if (typeof name !== 'string' || !/^[\w .+@-]{1,100}$/.test(name) || name.startsWith('-')) {
      throw new HttpError(400, 'Invalid library name');
    }
    const r = await withSlot(() => run(['lib', 'install', name], { timeout: 300_000 }));
    cache.clear();
    return send(res, 200, { ok: r.code === 0, output: `${r.stdout}\n${r.stderr}`.trim() });
  }

  throw new HttpError(404, 'Not found');
}

const server = http.createServer((req, res) => {
  handle(req, res).catch((err) => {
    const status = err instanceof HttpError ? err.status : 500;
    if (status === 500) console.error(err);
    if (!res.headersSent) send(res, status, { error: err.message });
    else res.end();
  });
});

/** A library's version from its library.properties ('' if unknown). */
async function libraryVersion(dir) {
  try {
    const text = await fs.readFile(path.join(dir, 'library.properties'), 'utf8');
    return /^version=(.*)$/m.exec(text)?.[1].trim() ?? '';
  } catch {
    return '';
  }
}

/**
 * Copy the image's pre-installed libraries into the libraries volume.
 * Docker fills a named volume from the image only when the volume is first
 * created, so without this, libraries added to the image later stay hidden
 * behind an older volume. Copies are marked; a marked copy is replaced when
 * the image brings another version, and libraries installed from the UI
 * (unmarked) are never touched.
 */
async function syncBundledLibraries() {
  if (!BUNDLED_LIBRARIES || !USER_LIBRARIES) return;
  let names;
  try {
    names = (await fs.readdir(BUNDLED_LIBRARIES, { withFileTypes: true })).filter((d) => d.isDirectory()).map((d) => d.name);
  } catch {
    return;
  }
  await fs.mkdir(USER_LIBRARIES, { recursive: true });
  for (const name of names) {
    const src = path.join(BUNDLED_LIBRARIES, name);
    const dest = path.join(USER_LIBRARIES, name);
    const version = await libraryVersion(src);
    let action = 'add';
    try {
      await fs.access(dest);
      let marker = null;
      try {
        marker = (await fs.readFile(path.join(dest, BUNDLED_MARKER), 'utf8')).trim();
      } catch {}
      if (marker === null) continue; // installed (or updated) by the user: keep theirs
      if (marker === version) continue; // already this version
      action = 'update';
      await fs.rm(dest, { recursive: true, force: true });
    } catch {}
    try {
      await fs.cp(src, dest, { recursive: true });
      await fs.writeFile(path.join(dest, BUNDLED_MARKER), `${version}\n`);
      console.log(`  library ${action === 'add' ? 'added' : 'updated'}: ${name} ${version}`);
    } catch (err) {
      console.error(`  could not copy library ${name}: ${err.message}`);
    }
  }
}

await syncBundledLibraries();

server.listen(PORT, HOST, () => {
  console.log(`Arduino Sim Lab listening on http://${HOST}:${PORT}`);
  console.log(`  static files: ${STATIC_DIR}`);
  console.log(`  projects:     ${PROJECTS_DIR}`);
  console.log(`  arduino-cli:  ${ARDUINO_CLI}`);
});

for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => server.close(() => process.exit(0)));
