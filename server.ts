import 'dotenv/config';
import express from 'express';
import { execFile } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { createServer as createViteServer } from 'vite';

const execFileAsync = promisify(execFile);
const ROOT_DIR = process.cwd();
const RW5_ROOT = ROOT_DIR;
const DIST_BIN_DIR = path.join(RW5_ROOT, 'dist-bin');
const NSH_BIN_PATH = path.join(RW5_ROOT, 'build', 'rw5_nsh');

interface TreeNode {
  path: string;
  name: string;
  type: 'file' | 'dir';
  size?: number;
}

export interface CompiledBinaryArtifact {
  filename: string;
  kind: 'ELF_SIM' | 'RAW_BIN' | 'RW5_FW' | 'RPK_APP';
  targetArch: string;
  sizeBytes: number;
  sha256: string;
}

function getMapsApiKey(): string {
  return (
    process.env.VITE_GOOGLE_MAPS_API_KEY ||
    process.env.GOOGLE_MAPS_API_KEY ||
    ''
  ).trim();
}

function collectWorkspaceTree(dir: string, relBase = ''): TreeNode[] {
  const results: TreeNode[] = [];
  if (!fs.existsSync(dir)) return results;
  const entries = fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => {
    if (a.isDirectory() !== b.isDirectory()) return a.isDirectory() ? -1 : 1;
    return a.name.localeCompare(b.name);
  });
  for (const entry of entries) {
    if (
      entry.name === 'build' ||
      entry.name === 'build-arm' ||
      entry.name === 'dist' ||
      entry.name === 'dist-bin' ||
      entry.name === '.git' ||
      entry.name === '.aistudio' ||
      entry.name === '.gmp_cache' ||
      entry.name === '.playwright-cli' ||
      entry.name === 'node_modules'
    ) {
      continue;
    }
    const rel = relBase ? `${relBase}/${entry.name}` : entry.name;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push({ path: rel, name: entry.name, type: 'dir' });
      results.push(...collectWorkspaceTree(full, rel));
    } else {
      const st = fs.statSync(full);
      results.push({ path: rel, name: entry.name, type: 'file', size: st.size });
    }
  }
  return results;
}

function collectCompiledBinaries(): CompiledBinaryArtifact[] {
  if (!fs.existsSync(DIST_BIN_DIR)) return [];
  const entries = fs.readdirSync(DIST_BIN_DIR).sort();
  return entries
    .map((filename): CompiledBinaryArtifact | null => {
      const full = path.join(DIST_BIN_DIR, filename);
      const st = fs.statSync(full);
      if (!st.isFile()) return null;
      const buf = fs.readFileSync(full);
      const sha256 = crypto.createHash('sha256').update(buf).digest('hex');
      let kind: CompiledBinaryArtifact['kind'] = 'ELF_SIM';
      let targetArch = 'x86_64 Host ELF';
      if (filename.endsWith('.bin')) {
        kind = 'RAW_BIN';
        targetArch = 'Raw objcopy binary payload';
      } else if (filename.endsWith('.rw5fw')) {
        kind = 'RW5_FW';
        targetArch = 'RW5F Signed Header + SHA-256 + Payload';
      } else if (filename.endsWith('.rpk')) {
        kind = 'RPK_APP';
        targetArch = 'Xiaomi Vela QuickApp ZIP (.rpk)';
      }
      return {
        filename,
        kind,
        targetArch,
        sizeBytes: buf.length,
        sha256,
      };
    })
    .filter((x): x is CompiledBinaryArtifact => x !== null);
}

async function inspectZipRpkBuffer(buf: Buffer) {
  const sha256 = crypto.createHash('sha256').update(buf).digest('hex');
  const tmpFile = path.join(
    os.tmpdir(),
    `rw5-rpk-${Date.now()}-${Math.random().toString(16).slice(2)}.rpk`
  );
  try {
    fs.writeFileSync(tmpFile, buf);
    const { stdout: listOut } = await execFileAsync('unzip', ['-Z1', tmpFile]);
    const files = listOut.split(/\r?\n/).filter(Boolean);
    const manifestEntry = files.find(
      (f) => f === 'manifest.json' || f.endsWith('/manifest.json')
    );
    if (!manifestEntry) {
      return {
        valid: false,
        sha256,
        sizeBytes: buf.length,
        files,
        error: 'No manifest.json found inside .rpk archive',
      };
    }
    const { stdout: manifestRaw } = await execFileAsync('unzip', [
      '-p',
      tmpFile,
      manifestEntry,
    ]);
    const manifest = JSON.parse(manifestRaw);
    const valid = Boolean(manifest?.package && manifest?.name);
    return {
      valid,
      sha256,
      sizeBytes: buf.length,
      files,
      manifest,
      error: valid ? null : 'manifest.json missing package or name',
    };
  } catch (err) {
    return {
      valid: false,
      sha256,
      sizeBytes: buf.length,
      files: [],
      error:
        err instanceof Error ? err.message : 'Failed to parse .rpk ZIP archive',
    };
  } finally {
    if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile);
  }
}

async function ensureNshBinaryBuilt(): Promise<void> {
  if (!fs.existsSync(NSH_BIN_PATH)) {
    await execFileAsync('make', ['-C', RW5_ROOT, 'build/rw5_nsh'], {
      timeout: 20000,
    });
  }
}

function isQuotaError(status: number, bodyText: string): boolean {
  return (
    status === 429 ||
    bodyText.includes('RESOURCE_EXHAUSTED') ||
    bodyText.includes('RATE_LIMIT_EXCEEDED') ||
    bodyText.includes('OVER_QUERY_LIMIT')
  );
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '6mb' }));

  app.get('/api/workspace/summary', (_req, res) => {
    try {
      const specsPath = path.join(RW5_ROOT, 'hardware', 'bes2700ibp_specs.json');
      const specs = fs.existsSync(specsPath)
        ? JSON.parse(fs.readFileSync(specsPath, 'utf8'))
        : null;
      const samplesDir = path.join(RW5_ROOT, 'rpk', 'samples');
      const samplePackages: Array<{
        filename: string;
        sizeBytes: number;
        sha256: string;
      }> = [];
      if (fs.existsSync(samplesDir)) {
        for (const f of fs.readdirSync(samplesDir)) {
          if (f.endsWith('.rpk')) {
            const full = path.join(samplesDir, f);
            const buf = fs.readFileSync(full);
            samplePackages.push({
              filename: f,
              sizeBytes: buf.length,
              sha256: crypto.createHash('sha256').update(buf).digest('hex'),
            });
          }
        }
      }
      const tree = collectWorkspaceTree(RW5_ROOT);
      const compiledBinaries = collectCompiledBinaries();
      res.json({
        rw5RootExists: fs.existsSync(RW5_ROOT),
        legacyAiotjsExists: fs.existsSync(
          path.resolve(ROOT_DIR, 'redmi-watch5-global-aiotjs')
        ),
        specs,
        samplePackages,
        compiledBinaries,
        tree,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Summary failed',
      });
    }
  });

  app.get('/api/workspace/file', (req, res) => {
    const relPath = String(req.query.path || '');
    if (!relPath || relPath.includes('..')) {
      res.status(400).json({ error: 'Invalid file path' });
      return;
    }
    const resolved = path.resolve(RW5_ROOT, relPath);
    if (!resolved.startsWith(RW5_ROOT + path.sep) || path.basename(resolved).startsWith('.env')) {
      res.status(403).json({ error: 'Path rejected' });
      return;
    }
    if (!fs.existsSync(resolved) || fs.statSync(resolved).isDirectory()) {
      res.status(404).json({ error: 'File not found' });
      return;
    }
    const content = fs.readFileSync(resolved, 'utf8');
    res.json({ path: relPath, content: content.slice(0, 40000) });
  });

  app.get('/api/binaries/download/:filename', (req, res) => {
    const filename = path.basename(String(req.params.filename || ''));
    if (!filename || filename.includes('..')) {
      res.status(400).json({ error: 'Invalid filename' });
      return;
    }
    const full = path.resolve(DIST_BIN_DIR, filename);
    if (!full.startsWith(DIST_BIN_DIR + path.sep) || !fs.existsSync(full)) {
      res.status(404).json({ error: 'Binary artifact not found' });
      return;
    }
    res.download(full, filename);
  });

  app.post('/api/host/run-tests', async (_req, res) => {
    try {
      const { stdout, stderr } = await execFileAsync('make', ['-C', RW5_ROOT, 'test'], {
        timeout: 25000,
      });
      res.json({
        ok: true,
        exitCode: 0,
        stdout,
        stderr,
        compiledBinaries: collectCompiledBinaries(),
        timestamp: new Date().toISOString(),
      });
    } catch (err: unknown) {
      const e = err as {
        code?: number;
        stdout?: string;
        stderr?: string;
        message?: string;
      };
      res.status(500).json({
        ok: false,
        exitCode: e.code ?? 1,
        stdout: e.stdout ?? '',
        stderr: e.stderr ?? e.message ?? 'Execution failed',
        compiledBinaries: collectCompiledBinaries(),
        timestamp: new Date().toISOString(),
      });
    }
  });

  app.post('/api/host/compile-binaries', async (_req, res) => {
    try {
      const { stdout, stderr } = await execFileAsync(
        'make',
        ['-C', RW5_ROOT, 'clean', 'test'],
        { timeout: 30000 }
      );
      res.json({
        ok: true,
        exitCode: 0,
        stdout,
        stderr,
        compiledBinaries: collectCompiledBinaries(),
        timestamp: new Date().toISOString(),
      });
    } catch (err: unknown) {
      const e = err as {
        code?: number;
        stdout?: string;
        stderr?: string;
        message?: string;
      };
      res.status(500).json({
        ok: false,
        exitCode: e.code ?? 1,
        stdout: e.stdout ?? '',
        stderr: e.stderr ?? e.message ?? 'Compile failed',
        compiledBinaries: collectCompiledBinaries(),
        timestamp: new Date().toISOString(),
      });
    }
  });

  // Real compiled C NuttX NSH shell execution (used by Watch Terminal & SSH Tab)
  app.post('/api/nsh/exec', async (req, res) => {
    try {
      const { command, ssh } = req.body as { command?: string; ssh?: boolean };
      const cmd = String(command ?? '').trim().slice(0, 220);
      if (!cmd) {
        res.json({ ok: true, output: '', exitCode: 0 });
        return;
      }

      if (cmd === 'ls /workspace' || cmd === 'ls /RW5-NutOS' || cmd === 'ls /') {
        const items = fs.readdirSync(RW5_ROOT).filter((n) => !n.startsWith('.env')).sort().join('  ');
        res.json({ ok: true, output: `RW5-NutOS (/):\n  ${items}`, exitCode: 0 });
        return;
      }
      if (cmd === 'ls /dist-bin') {
        const bins = collectCompiledBinaries()
          .map((b) => `${b.filename.padEnd(32)} ${String(b.sizeBytes).padStart(7)}B  ${b.sha256.slice(0, 16)}`)
          .join('\n');
        res.json({ ok: true, output: bins || 'No binaries built yet.', exitCode: 0 });
        return;
      }

      await ensureNshBinaryBuilt();
      const args = ssh ? ['--ssh', '-c', cmd] : ['-c', cmd];
      const { stdout, stderr } = await execFileAsync(NSH_BIN_PATH, args, {
        timeout: 5000,
      });
      res.json({
        ok: true,
        output: (stdout || stderr).trimEnd(),
        exitCode: 0,
        binary: 'build/rw5_nsh',
      });
    } catch (err: unknown) {
      const e = err as { code?: number; stdout?: string; stderr?: string; message?: string };
      res.json({
        ok: false,
        output: (e.stdout || e.stderr || e.message || 'nsh exec error').trimEnd(),
        exitCode: e.code ?? 1,
      });
    }
  });

  // Google Maps Platform Weather API server proxy (Current + Hourly + 5-Day Forecast)
  app.get('/api/weather/detailed', async (req, res) => {
    const lat = Number(req.query.lat);
    const lng = Number(req.query.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      res.status(400).json({ error: 'Valid lat and lng query parameters are required.' });
      return;
    }

    const apiKey = getMapsApiKey();
    if (!apiKey) {
      res.status(503).json({
        error: 'Google Maps API key not configured on server.',
        quotaExceeded: false,
      });
      return;
    }

    const headers = {
      'X-Goog-Maps-Solution-ID': 'gmp_mcp_codeassist_v1_aistudio',
    };

    try {
      const currentUrl = new URL('https://weather.googleapis.com/v1/currentConditions:lookup');
      currentUrl.searchParams.set('key', apiKey);
      currentUrl.searchParams.set('location.latitude', String(lat));
      currentUrl.searchParams.set('location.longitude', String(lng));
      currentUrl.searchParams.set('unitsSystem', 'METRIC');

      const hourlyUrl = new URL('https://weather.googleapis.com/v1/forecast/hours:lookup');
      hourlyUrl.searchParams.set('key', apiKey);
      hourlyUrl.searchParams.set('location.latitude', String(lat));
      hourlyUrl.searchParams.set('location.longitude', String(lng));
      hourlyUrl.searchParams.set('hours', '12');
      hourlyUrl.searchParams.set('pageSize', '12');

      const dailyUrl = new URL('https://weather.googleapis.com/v1/forecast/days:lookup');
      dailyUrl.searchParams.set('key', apiKey);
      dailyUrl.searchParams.set('location.latitude', String(lat));
      dailyUrl.searchParams.set('location.longitude', String(lng));
      dailyUrl.searchParams.set('days', '5');
      dailyUrl.searchParams.set('pageSize', '5');

      const [curResp, hrResp, dayResp] = await Promise.all([
        fetch(currentUrl.toString(), { headers }),
        fetch(hourlyUrl.toString(), { headers }),
        fetch(dailyUrl.toString(), { headers }),
      ]);

      const curText = await curResp.text();
      if (!curResp.ok) {
        const quota = isQuotaError(curResp.status, curText);
        res.status(quota ? 429 : curResp.status).json({
          quotaExceeded: quota,
          error: `Weather API HTTP ${curResp.status}`,
          details: curText.slice(0, 400),
        });
        return;
      }

      const current = JSON.parse(curText);
      const hourly = hrResp.ok ? JSON.parse(await hrResp.text()) : { forecastHours: [] };
      const daily = dayResp.ok ? JSON.parse(await dayResp.text()) : { forecastDays: [] };

      res.json({
        source: 'google_weather_api',
        current,
        hourly: hourly.forecastHours ?? [],
        daily: daily.forecastDays ?? [],
      });
    } catch (err) {
      res.status(502).json({
        quotaExceeded: false,
        error: err instanceof Error ? err.message : 'Weather proxy request failed',
      });
    }
  });

  // Google Maps Platform Routes API v2 server proxy (avoids browser CORS Trap CF1)
  app.post('/api/maps/route', async (req, res) => {
    const apiKey = getMapsApiKey();
    if (!apiKey) {
      res.status(503).json({
        error: 'Google Maps API key not configured on server.',
        quotaExceeded: false,
      });
      return;
    }

    const {
      origin,
      destination,
      intermediates = [],
      travelMode = 'DRIVE',
      optimizeWaypointOrder = false,
    } = req.body as {
      origin?: { lat: number; lng: number };
      destination?: { lat: number; lng: number };
      intermediates?: Array<{ lat: number; lng: number }>;
      travelMode?: 'DRIVE' | 'WALK' | 'BICYCLE';
      optimizeWaypointOrder?: boolean;
    };

    if (!origin || !destination) {
      res.status(400).json({ error: 'origin and destination coordinates are required.' });
      return;
    }

    const mode = ['DRIVE', 'WALK', 'BICYCLE'].includes(travelMode) ? travelMode : 'DRIVE';
    const payload: Record<string, unknown> = {
      origin: {
        location: { latLng: { latitude: origin.lat, longitude: origin.lng } },
      },
      destination: {
        location: { latLng: { latitude: destination.lat, longitude: destination.lng } },
      },
      travelMode: mode,
      languageCode: 'en-US',
      units: 'METRIC',
    };

    if (mode === 'DRIVE') {
      payload.routingPreference = 'TRAFFIC_AWARE';
    }
    if (Array.isArray(intermediates) && intermediates.length > 0) {
      payload.intermediates = intermediates.map((pt) => ({
        location: { latLng: { latitude: pt.lat, longitude: pt.lng } },
      }));
      if (optimizeWaypointOrder) {
        payload.optimizeWaypointOrder = true;
      }
    }

    try {
      const response = await fetch('https://routes.googleapis.com/directions/v2:computeRoutes', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Goog-Api-Key': apiKey,
          'X-Goog-Maps-Solution-ID': 'gmp_mcp_codeassist_v1_aistudio',
          'X-Goog-FieldMask':
            'routes.distanceMeters,routes.duration,routes.polyline.encodedPolyline,routes.optimizedIntermediateWaypointIndex,routes.legs.distanceMeters,routes.legs.duration,routes.legs.steps.navigationInstruction,routes.legs.steps.distanceMeters,routes.legs.steps.staticDuration',
        },
        body: JSON.stringify(payload),
      });

      const rawText = await response.text();
      if (!response.ok) {
        const quota = isQuotaError(response.status, rawText);
        res.status(quota ? 429 : response.status).json({
          quotaExceeded: quota,
          error: `Routes API HTTP ${response.status}`,
          details: rawText.slice(0, 500),
        });
        return;
      }

      const data = JSON.parse(rawText);
      res.json(data);
    } catch (err) {
      res.status(502).json({
        quotaExceeded: false,
        error: err instanceof Error ? err.message : 'Routes API proxy request failed',
      });
    }
  });

  app.post('/api/rpk/inspect', async (req, res) => {
    try {
      const { sampleFilename, base64Data } = req.body as {
        sampleFilename?: string;
        base64Data?: string;
      };
      let buf: Buffer | null = null;
      if (sampleFilename) {
        if (sampleFilename.includes('..') || sampleFilename.includes('/')) {
          res.status(400).json({ error: 'Invalid sample filename' });
          return;
        }
        const target = path.join(RW5_ROOT, 'rpk', 'samples', sampleFilename);
        if (!fs.existsSync(target)) {
          res.status(404).json({ error: 'Sample .rpk not found' });
          return;
        }
        buf = fs.readFileSync(target);
      } else if (base64Data) {
        buf = Buffer.from(base64Data, 'base64');
      }
      if (!buf || buf.length === 0) {
        res.status(400).json({ error: 'No .rpk payload provided' });
        return;
      }
      const result = await inspectZipRpkBuffer(buf);
      res.json(result);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Inspect failed',
      });
    }
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(ROOT_DIR, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`RW5-NutOS Workbench listening on http://0.0.0.0:${port}`);
  });
}

startServer();
