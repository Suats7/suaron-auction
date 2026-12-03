import { execFileSync, spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import {
  createWriteStream,
  existsSync,
  mkdirSync,
  openSync,
  readSync,
  closeSync,
  renameSync,
  statSync,
  unlinkSync,
} from 'node:fs';
import { createServer } from 'node:net';
import { networkInterfaces } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const WORKSPACE_ROOT = resolve(__dirname, '..');

const CLOUDFLARED_DOWNLOAD_URL =
  'https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe';
const LOCAL_CLOUDFLARED_PATH = join(WORKSPACE_ROOT, 'tools', 'cloudflared.exe');
const DB_PATH = join(WORKSPACE_ROOT, 'server', 'data', 'suaron.db');
const CLIENT_ENTRY = join(WORKSPACE_ROOT, 'client', 'dist', 'index.html');
const SERVER_ENTRY = join(WORKSPACE_ROOT, 'server', 'dist', 'index.js');

const EXCLUDED_TRYCLOUDFLARE_URLS = new Set([
  'https://api.trycloudflare.com',
  'https://www.trycloudflare.com',
  'https://update.trycloudflare.com',
]);

function delay(ms) {
  return new Promise((resolveDelay) => setTimeout(resolveDelay, ms));
}

function parseCliArgs(argv) {
  let mode = '';
  let provider = 'auto';
  let noOpen = false;
  let smoke = false;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i] ?? '';
    if (arg === '--no-open') {
      noOpen = true;
    } else if (arg === '--smoke') {
      smoke = true;
      noOpen = true;
    } else if (arg.startsWith('--mode=')) {
      mode = arg.slice('--mode='.length).trim().toLowerCase();
    } else if (arg === '--mode' && i + 1 < argv.length) {
      mode = (argv[i + 1] ?? '').trim().toLowerCase();
      i += 1;
    } else if (arg.startsWith('--provider=')) {
      provider = arg.slice('--provider='.length).trim().toLowerCase();
    } else if (arg === '--provider' && i + 1 < argv.length) {
      provider = (argv[i + 1] ?? '').trim().toLowerCase();
      i += 1;
    }
  }

  return { mode, provider, noOpen, smoke };
}

function ensureBuiltArtifacts() {
  if (!existsSync(CLIENT_ENTRY) || !existsSync(SERVER_ENTRY)) {
    throw new Error(
      'Derlenmiş istemci veya sunucu dosyaları bulunamadı. Önce proje klasöründe "npm run build" çalıştırın.'
    );
  }
}

function tryBindPort(host, port) {
  return new Promise((resolvePort, rejectPort) => {
    const probe = createServer();
    probe.once('error', (err) => {
      rejectPort(err);
    });
    probe.once('listening', () => {
      const addr = probe.address();
      const boundPort =
        addr && typeof addr === 'object' ? addr.port : port;
      probe.close(() => resolvePort(boundPort));
    });
    probe.listen(port, host);
  });
}

async function pickFreePort(host, preferredPort = 3001) {
  try {
    return await tryBindPort(host, preferredPort);
  } catch {
    return tryBindPort(host, 0);
  }
}

function isTailscaleIp(ip) {
  const parts = ip.split('.').map(Number);
  return parts.length === 4 && parts[0] === 100 && parts[1] >= 64 && parts[1] <= 127;
}

function ipSortScore(ip) {
  if (ip.startsWith('192.168.')) return 0;
  if (ip.startsWith('10.')) return 1;
  if (isTailscaleIp(ip)) return 2;
  return 3;
}

function discoverNetworkUrls(port) {
  const nets = networkInterfaces();
  const lanUrls = [];
  const tailscaleUrls = [];
  const seenIps = new Set();

  for (const entries of Object.values(nets)) {
    if (!entries) continue;
    for (const entry of entries) {
      if (entry.family !== 'IPv4' || entry.internal) continue;
      if (entry.address.startsWith('169.254.')) continue;
      if (seenIps.has(entry.address)) continue;
      seenIps.add(entry.address);

      const url = `http://${entry.address}:${port}`;
      if (isTailscaleIp(entry.address)) {
        tailscaleUrls.push({ ip: entry.address, url });
      } else {
        lanUrls.push({ ip: entry.address, url });
      }
    }
  }

  lanUrls.sort((a, b) => ipSortScore(a.ip) - ipSortScore(b.ip));
  return {
    lanUrls: lanUrls.map((x) => x.url),
    tailscaleUrls: tailscaleUrls.map((x) => x.url),
  };
}

function copyToClipboard(text) {
  if (process.platform !== 'win32' || !text) return false;
  try {
    execFileSync(
      'powershell.exe',
      ['-NoProfile', '-Command', 'Set-Clipboard -Value $env:SUARON_CLIPBOARD_TEXT'],
      {
        env: { ...process.env, SUARON_CLIPBOARD_TEXT: text },
        stdio: 'ignore',
      }
    );
    return true;
  } catch {
    return false;
  }
}

function openInBrowser(url) {
  if (!/^https?:\/\//i.test(url)) return;
  try {
    if (process.platform === 'win32') {
      execFileSync(
        'powershell.exe',
        ['-NoProfile', '-Command', 'Start-Process $env:SUARON_OPEN_URL'],
        {
          env: { ...process.env, SUARON_OPEN_URL: url },
          stdio: 'ignore',
        }
      );
    }
  } catch {
    // Non-fatal if OS browser launch fails
  }
}

function findBinaryOnPath(binaryName) {
  if (process.platform !== 'win32') return null;
  try {
    const out = execFileSync('where.exe', [binaryName], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    const first = out
      .split(/\r?\n/)
      .map((line) => line.trim())
      .find((line) => line.length > 0 && existsSync(line));
    return first ?? null;
  } catch {
    return null;
  }
}

function findSshBinary() {
  const fromPath = findBinaryOnPath('ssh.exe');
  if (fromPath) return fromPath;
  const systemSsh = 'C:\\Windows\\System32\\OpenSSH\\ssh.exe';
  return existsSync(systemSsh) ? systemSsh : null;
}

function validateWindowsExecutable(filePath) {
  const stats = statSync(filePath);
  if (stats.size < 10_000_000) {
    throw new Error(`İndirilen cloudflared dosyası beklenenden küçük (${stats.size} bayt).`);
  }
  const fd = openSync(filePath, 'r');
  try {
    const header = Buffer.alloc(2);
    readSync(fd, header, 0, 2, 0);
    if (header[0] !== 0x4d || header[1] !== 0x5a) {
      throw new Error('İndirilen dosya geçerli bir Windows çalıştırılabilir dosyası (MZ) değil.');
    }
  } finally {
    closeSync(fd);
  }
}

async function ensureCloudflaredBinary(quiet = false) {
  const pathBinary = findBinaryOnPath('cloudflared');
  if (pathBinary) {
    return pathBinary;
  }
  if (existsSync(LOCAL_CLOUDFLARED_PATH)) {
    return LOCAL_CLOUDFLARED_PATH;
  }

  mkdirSync(dirname(LOCAL_CLOUDFLARED_PATH), { recursive: true });
  const tmpPath = `${LOCAL_CLOUDFLARED_PATH}.tmp`;
  if (existsSync(tmpPath)) {
    unlinkSync(tmpPath);
  }

  if (!quiet) {
    console.log(
      '[SUARON] İlk kullanım için resmi Cloudflare Tunnel aracı (cloudflared.exe, ~55 MB) indiriliyor...'
    );
  }

  try {
    const res = await fetch(CLOUDFLARED_DOWNLOAD_URL, {
      redirect: 'follow',
      signal: AbortSignal.timeout(120_000),
    });
    if (!res.ok || !res.body) {
      throw new Error(`İndirme başarısız (HTTP ${res.status}).`);
    }

    const writable = createWriteStream(tmpPath);
    await pipeline(Readable.fromWeb(res.body), writable);
    validateWindowsExecutable(tmpPath);
    renameSync(tmpPath, LOCAL_CLOUDFLARED_PATH);
    execFileSync(LOCAL_CLOUDFLARED_PATH, ['--version'], { stdio: 'ignore' });
    if (!quiet) {
      console.log('[SUARON] cloudflared.exe hazırlandı (sonraki açılışlarda tekrar indirilmeyecek).');
    }
    return LOCAL_CLOUDFLARED_PATH;
  } catch (err) {
    if (existsSync(tmpPath)) {
      try {
        unlinkSync(tmpPath);
      } catch {
        // ignore cleanup failure
      }
    }
    throw err;
  }
}

async function waitForHealth(baseUrl, timeoutMs = 15_000) {
  const deadline = Date.now() + timeoutMs;
  let lastError = null;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`${baseUrl}/api/health`, {
        signal: AbortSignal.timeout(3_500),
      });
      if (res.ok) {
        return res.status;
      }
      lastError = new Error(`HTTP ${res.status}`);
    } catch (err) {
      lastError = err;
    }
    await delay(500);
  }
  throw new Error(
    `Sunucu sağlık kontrolü yanıt vermedi (${baseUrl}): ${
      lastError instanceof Error ? lastError.message : 'zaman aşımı'
    }`
  );
}

function waitForProcessUrl(proc, options) {
  const { label, urlRegex, excludedUrls = new Set(), timeoutMs = 30_000 } = options;
  return new Promise((resolveUrl, rejectUrl) => {
    let settled = false;
    const recentLogs = [];

    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      rejectUrl(
        new Error(
          `${label} geçici linki zamanında alınamadı.\nSon çıktı:\n${recentLogs.slice(-8).join('\n')}`
        )
      );
    }, timeoutMs);

    const handleChunk = (chunk) => {
      const text = chunk.toString('utf8');
      for (const line of text.split(/\r?\n/)) {
        const trimmed = line.trim();
        if (trimmed) {
          recentLogs.push(trimmed);
          if (recentLogs.length > 30) recentLogs.shift();
        }
      }
      const matches = text.match(urlRegex);
      if (matches) {
        for (const candidate of matches) {
          const normalized = candidate.toLowerCase();
          if (!excludedUrls.has(normalized)) {
            if (!settled) {
              settled = true;
              clearTimeout(timer);
              resolveUrl(normalized);
            }
            return;
          }
        }
      }
    };

    proc.stdout?.on('data', handleChunk);
    proc.stderr?.on('data', handleChunk);
    proc.once('exit', (code) => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        rejectUrl(
          new Error(
            `${label} beklenmedik şekilde kapandı (kod: ${code ?? 'null'}).\n${recentLogs.slice(-8).join('\n')}`
          )
        );
      }
    });
  });
}

async function startCloudflareTunnel(port, quiet) {
  const cloudflaredBin = await ensureCloudflaredBinary(quiet);
  const proc = spawn(
    cloudflaredBin,
    ['tunnel', '--url', `http://127.0.0.1:${port}`, '--no-autoupdate'],
    {
      cwd: WORKSPACE_ROOT,
      stdio: ['ignore', 'pipe', 'pipe'],
    }
  );
  try {
    const url = await waitForProcessUrl(proc, {
      label: 'Cloudflare',
      urlRegex: /https:\/\/[a-z0-9-]+\.trycloudflare\.com/gi,
      excludedUrls: EXCLUDED_TRYCLOUDFLARE_URLS,
      timeoutMs: 35_000,
    });
    return { proc, url, provider: 'cloudflare' };
  } catch (err) {
    await killChildTree(proc);
    throw err;
  }
}

async function startLocalhostRunTunnel(port) {
  const sshBin = findSshBinary();
  if (!sshBin) {
    throw new Error('Windows OpenSSH (ssh.exe) bulunamadı.');
  }
  const proc = spawn(
    sshBin,
    [
      '-T',
      '-o',
      'StrictHostKeyChecking=accept-new',
      '-o',
      'BatchMode=yes',
      '-o',
      'ConnectTimeout=10',
      '-o',
      'ExitOnForwardFailure=yes',
      '-o',
      'ServerAliveInterval=30',
      '-R',
      `80:127.0.0.1:${port}`,
      'nokey@localhost.run',
    ],
    {
      cwd: WORKSPACE_ROOT,
      stdio: ['ignore', 'pipe', 'pipe'],
    }
  );
  try {
    const url = await waitForProcessUrl(proc, {
      label: 'localhost.run',
      urlRegex: /https:\/\/[a-z0-9.-]+\.lhr\.life/gi,
      excludedUrls: new Set(['https://admin.localhost.run']),
      timeoutMs: 25_000,
    });
    return { proc, url, provider: 'localhost.run' };
  } catch (err) {
    await killChildTree(proc);
    throw err;
  }
}

async function establishTunnel(port, providerPreference, quiet) {
  if (providerPreference === 'cloudflare') {
    return startCloudflareTunnel(port, quiet);
  }
  if (providerPreference === 'lhr') {
    return startLocalhostRunTunnel(port);
  }
  try {
    return await startCloudflareTunnel(port, quiet);
  } catch (err) {
    if (!quiet) {
      console.log(
        `[SUARON] Cloudflare geçici tünel yoğunluk nedeniyle yanıt vermedi (${
          err instanceof Error ? err.message.split('\n')[0] : 'hata'
        }), yedek HTTPS tüneline (localhost.run) geçiliyor...`
      );
    }
    return startLocalhostRunTunnel(port);
  }
}

async function killChildTree(child) {
  if (!child || child.exitCode !== null) return;
  try {
    child.kill('SIGTERM');
  } catch {
    // ignore
  }

  const deadline = Date.now() + 1_200;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) return;
    await delay(100);
  }

  if (child.exitCode === null && child.pid && process.platform === 'win32') {
    try {
      execFileSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], {
        stdio: 'ignore',
      });
    } catch {
      // already exited
    }
  }
}

async function selectModeInteractive() {
  console.log('');
  console.log('==============================================================');
  console.log('  SUARON AUCTION — ARKADAŞLA ÖZEL OYUN BAŞLATICI');
  console.log('==============================================================');
  console.log('  1) Uzaktan İnternetten Oyna (Önerilen)');
  console.log('     -> Tek kullanımlık HTTPS linki (Cloudflare / localhost.run)');
  console.log('     -> Kurulum yok, bu pencereyi kapatınca link anında silinir');
  console.log('');
  console.log('  2) Aynı Wi-Fi veya Tailscale Üzerinden Oyna');
  console.log('     -> Yerel ağ (192.168.x.x) veya özel VPN IP adresi');
  console.log('==============================================================');

  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try {
    const answer = (await rl.question('Seçiminiz [1/2] (Varsayılan 1): ')).trim();
    if (answer === '2') return 'lan';
    return 'tunnel';
  } finally {
    rl.close();
  }
}

async function fetchSmokeWithRetry(label, url, init = {}, attempts = 3) {
  let lastError = null;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      return await fetch(url, {
        ...init,
        signal: AbortSignal.timeout(12_000),
      });
    } catch (err) {
      lastError = err;
      if (attempt < attempts) {
        await delay(800);
      }
    }
  }
  const detail =
    lastError && typeof lastError === 'object' && 'cause' in lastError && lastError.cause
      ? `${lastError.message} (${String(lastError.cause)})`
      : lastError instanceof Error
        ? lastError.message
        : String(lastError);
  throw new Error(`${label} isteği başarısız oldu: ${detail}`);
}

async function verifyEndpointSmoke(baseUrl) {
  const healthStatus = await waitForHealth(baseUrl, 25_000);

  const catRes = await fetchSmokeWithRetry('Kategoriler', `${baseUrl}/api/categories`);
  const catData = catRes.ok ? await catRes.json() : { categories: [] };
  const categoryCount = Array.isArray(catData.categories)
    ? catData.categories.length
    : 0;

  const sioRes = await fetchSmokeWithRetry(
    'Socket.IO',
    `${baseUrl}/socket.io/?EIO=4&transport=polling`
  );
  const sioText = await sioRes.text();
  const socketIoStatus = sioRes.status;
  const socketIoOk = socketIoStatus === 200 && sioText.startsWith('0{');

  const uploadRes = await fetchSmokeWithRetry(
    'Yükleme Kilidi',
    `${baseUrl}/api/uploads`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'image/png' },
      body: Buffer.from('not-an-admin'),
    }
  );

  const uploadLockedStatus = uploadRes.status;
  const ok =
    healthStatus === 200 &&
    categoryCount === 10 &&
    socketIoOk &&
    (uploadLockedStatus === 401 || uploadLockedStatus === 403);

  return {
    ok,
    healthStatus,
    categoryCount,
    socketIoStatus,
    socketIoOk,
    uploadLockedStatus,
  };
}

async function main() {
  ensureBuiltArtifacts();

  const args = parseCliArgs(process.argv.slice(2));
  let mode = args.mode;
  if (!mode) {
    if (args.smoke) {
      throw new Error('--smoke kullanırken --mode=tunnel veya --mode=lan belirtin.');
    }
    mode = await selectModeInteractive();
  }
  if (mode !== 'tunnel' && mode !== 'lan') {
    throw new Error(`Geçersiz mod: "${mode}". Yalnızca "tunnel" veya "lan" desteklenir.`);
  }
  if (
    args.provider !== 'auto' &&
    args.provider !== 'cloudflare' &&
    args.provider !== 'lhr'
  ) {
    throw new Error(
      `Geçersiz tünel sağlayıcısı: "${args.provider}". "auto", "cloudflare" veya "lhr" kullanın.`
    );
  }

  const ephemeralAdminKey = randomBytes(32).toString('hex');
  const bindHost = mode === 'tunnel' ? '127.0.0.1' : '0.0.0.0';
  const port = await pickFreePort(bindHost, 3001);
  const localUrl = `http://127.0.0.1:${port}`;

  const children = [];
  let cleanedUp = false;

  const cleanup = async () => {
    if (cleanedUp) return;
    cleanedUp = true;
    for (const child of [...children].reverse()) {
      await killChildTree(child);
    }
  };

  const handleSignal = () => {
    void cleanup().finally(() => process.exit(0));
  };
  process.on('SIGINT', handleSignal);
  process.on('SIGTERM', handleSignal);
  process.on('SIGHUP', handleSignal);

  try {
    const netUrls = mode === 'lan' ? discoverNetworkUrls(port) : { lanUrls: [], tailscaleUrls: [] };
    const corsOrigins =
      mode === 'lan'
        ? [
            `http://localhost:${port}`,
            `http://127.0.0.1:${port}`,
            ...netUrls.lanUrls,
            ...netUrls.tailscaleUrls,
          ].join(',')
        : '';

    const serverEnv = {
      ...process.env,
      PORT: String(port),
      HOST: bindHost,
      NODE_ENV: mode === 'tunnel' ? 'production' : 'development',
      ADMIN_API_KEY: ephemeralAdminKey,
      ALLOW_EXTERNAL_IMAGE_URLS: 'false',
      SUARON_DB_PATH: DB_PATH,
    };
    if (corsOrigins) {
      serverEnv.CORS_ORIGIN = corsOrigins;
    }

    const serverProc = spawn(process.execPath, [SERVER_ENTRY], {
      cwd: WORKSPACE_ROOT,
      env: serverEnv,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    children.push(serverProc);

    serverProc.stderr?.on('data', (chunk) => {
      if (!args.smoke) {
        process.stderr.write(chunk);
      }
    });

    await waitForHealth(localUrl, 15_000);

    if (mode === 'tunnel') {
      const tunnel = await establishTunnel(port, args.provider, args.smoke);
      children.push(tunnel.proc);

      if (args.smoke) {
        const smoke = await verifyEndpointSmoke(tunnel.url);
        console.log(
          JSON.stringify(
            {
              mode,
              provider: tunnel.provider,
              localUrl,
              tunnelUrl: tunnel.url,
              ...smoke,
            },
            null,
            2
          )
        );
        if (!smoke.ok) {
          process.exitCode = 1;
        }
        await cleanup();
        return;
      }

      const copied = copyToClipboard(tunnel.url);
      console.log('');
      console.log('==============================================================');
      console.log('  SUARON AUCTION UZAKTAN OYUN HAZIR!');
      console.log('==============================================================');
      console.log(`  Sağlayıcı      : ${tunnel.provider}`);
      console.log(`  Paylaşım Linki : ${tunnel.url}`);
      console.log(`  Pano Durumu    : ${copied ? 'Otomatik kopyalandı (Ctrl+V yapabilirsiniz)' : 'Manuel kopyalayın'}`);
      console.log(`  Yerel Sunucu   : ${localUrl} (Admin yükleme kilidi AKTİF)`);
      console.log('');
      console.log('  NASIL OYNANIR:');
      console.log('  1. Açılan tarayıcıda "Online Oda Oluştur"a tıkla.');
      console.log('  2. Oluşan davet linkini veya oda kodunu arkadaşına at.');
      console.log('  3. Oyun bitince bu siyah pencereyi kapat — geçici link anında iptal olur.');
      console.log('==============================================================');
      console.log('  (Kapatmak için Ctrl+C veya pencereyi kapatın)');

      if (!args.noOpen) {
        openInBrowser(tunnel.url);
      }

      await new Promise((resolveWait) => {
        tunnel.proc.once('exit', resolveWait);
        serverProc.once('exit', resolveWait);
      });
      await cleanup();
      return;
    }

    // LAN / Tailscale mode
    const primaryShare =
      netUrls.tailscaleUrls[0] ?? netUrls.lanUrls[0] ?? localUrl;

    if (args.smoke) {
      const smoke = await verifyEndpointSmoke(localUrl);
      console.log(
        JSON.stringify(
          {
            mode,
            localUrl,
            lanUrls: netUrls.lanUrls,
            tailscaleUrls: netUrls.tailscaleUrls,
            ...smoke,
          },
          null,
          2
        )
      );
      if (!smoke.ok) {
        process.exitCode = 1;
      }
      await cleanup();
      return;
    }

    const copied = copyToClipboard(primaryShare);
    console.log('');
    console.log('==============================================================');
    console.log('  SUARON AUCTION YEREL AĞ / TAILSCALE HAZIR!');
    console.log('==============================================================');
    console.log(`  Kendi Tarayıcın : http://localhost:${port}`);
    for (const u of netUrls.lanUrls) {
      console.log(`  Aynı Wi-Fi      : ${u}`);
    }
    for (const u of netUrls.tailscaleUrls) {
      console.log(`  Tailscale VPN   : ${u}`);
    }
    console.log(`  Pano Durumu     : ${copied ? `${primaryShare} panoya kopyalandı` : 'Linki yukarıdan kopyalayın'}`);
    console.log('');
    console.log('  Not: Aynı Wi-Fi için Windows Güvenlik Duvarı izin isterse "Özel Ağlar"a izin ver.');
    console.log('==============================================================');
    console.log('  (Kapatmak için Ctrl+C veya pencereyi kapatın)');

    if (!args.noOpen) {
      openInBrowser(`http://localhost:${port}`);
    }

    await new Promise((resolveWait) => {
      serverProc.once('exit', resolveWait);
    });
    await cleanup();
  } catch (err) {
    await cleanup();
    throw err;
  }
}

main().catch((err) => {
  console.error(
    '\n[SUARON HATA]',
    err instanceof Error ? err.message : String(err)
  );
  process.exit(1);
});
