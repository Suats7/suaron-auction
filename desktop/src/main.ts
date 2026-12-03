import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import type { Server as HttpServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import electron, {
  type BrowserWindow as BrowserWindowType,
  type Menu as MenuType,
  type MenuItemConstructorOptions,
} from 'electron';
import { createSuaronServer, type SuaronServerBundle } from '../../server/src/app.ts';

const { app, BrowserWindow, Menu, dialog, nativeTheme, shell } = electron;

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const DESKTOP_ROOT = resolve(__dirname, '..');

const PREFERRED_PORT = 43127;

interface SmokeReport {
  ok: boolean;
  serverUrl: string;
  healthStatus: number | null;
  categoryCount: number;
  minCategoryCharacterCount: number;
  totalCharacters: number;
  isDesktop: boolean;
  hasTitleText: boolean;
  consoleErrors: string[];
  pageError: string | null;
}

function getClientDistDir(): string {
  return app.isPackaged
    ? join(process.resourcesPath, 'renderer')
    : join(DESKTOP_ROOT, 'renderer');
}

function listenOnPort(
  httpServer: HttpServer,
  host: string,
  port: number
): Promise<number> {
  return new Promise((resolvePort, rejectPort) => {
    const onError = (err: NodeJS.ErrnoException) => {
      httpServer.off('listening', onListening);
      rejectPort(err);
    };
    const onListening = () => {
      httpServer.off('error', onError);
      const addr = httpServer.address() as AddressInfo | null;
      if (!addr || typeof addr.port !== 'number') {
        rejectPort(new Error('Yerel sunucu port bilgisi okunamadı.'));
        return;
      }
      resolvePort(addr.port);
    };
    httpServer.once('error', onError);
    httpServer.once('listening', onListening);
    httpServer.listen(port, host);
  });
}

async function bindServerPort(
  httpServer: HttpServer,
  host: string
): Promise<number> {
  try {
    return await listenOnPort(httpServer, host, PREFERRED_PORT);
  } catch (err) {
    const errno = err as NodeJS.ErrnoException;
    if (errno.code !== 'EADDRINUSE') {
      throw err;
    }
    return listenOnPort(httpServer, host, 0);
  }
}

function buildAppMenu(dataDir: string): MenuType {
  const viewSubmenu: MenuItemConstructorOptions[] = [
    { label: 'Yenile', role: 'reload' },
    { label: 'Tam Ekran', role: 'togglefullscreen' },
    { type: 'separator' },
    { label: 'Yakınlaştır', role: 'zoomIn' },
    { label: 'Uzaklaştır', role: 'zoomOut' },
    { label: 'Yakınlaştırmayı Sıfırla', role: 'resetZoom' },
  ];

  if (!app.isPackaged) {
    viewSubmenu.push(
      { type: 'separator' },
      { label: 'Geliştirici Araçları', role: 'toggleDevTools' }
    );
  }

  const template: MenuItemConstructorOptions[] = [
    {
      label: 'Uygulama',
      submenu: [
        {
          label: 'Veri Klasörünü Aç',
          click: () => {
            mkdirSync(dataDir, { recursive: true });
            void shell.openPath(dataDir);
          },
        },
        { type: 'separator' },
        { label: 'Çıkış', role: 'quit' },
      ],
    },
    {
      label: 'Görünüm',
      submenu: viewSubmenu,
    },
  ];

  return Menu.buildFromTemplate(template);
}

function writeSmokeReport(targetPath: string, report: SmokeReport): void {
  mkdirSync(dirname(targetPath), { recursive: true });
  writeFileSync(targetPath, JSON.stringify(report, null, 2), 'utf8');
}

function delay(ms: number): Promise<void> {
  return new Promise((resolveDelay) => setTimeout(resolveDelay, ms));
}

async function runSmokeChecks(
  win: BrowserWindowType,
  serverUrl: string,
  consoleErrors: string[],
  pageErrorRef: { value: string | null }
): Promise<SmokeReport> {
  let healthStatus: number | null = null;
  let categoryCount = 0;
  let minCategoryCharacterCount = 0;
  let totalCharacters = 0;

  try {
    const healthRes = await fetch(`${serverUrl}/api/health`);
    healthStatus = healthRes.status;

    const catRes = await fetch(`${serverUrl}/api/categories`);
    if (catRes.ok) {
      const data = (await catRes.json()) as {
        categories?: Array<{ characterCount?: number }>;
      };
      const cats = Array.isArray(data.categories) ? data.categories : [];
      categoryCount = cats.length;
      if (cats.length > 0) {
        const counts = cats.map((c) => c.characterCount ?? 0);
        minCategoryCharacterCount = Math.min(...counts);
        totalCharacters = counts.reduce((sum, n) => sum + n, 0);
      }
    }
  } catch (err) {
    pageErrorRef.value =
      err instanceof Error ? err.message : 'Sağlık kontrolü başarısız.';
  }

  let isDesktop = false;
  let hasTitleText = false;
  const deadline = Date.now() + 8000;

  while (Date.now() < deadline && !pageErrorRef.value) {
    try {
      const state = (await win.webContents.executeJavaScript(
        `(() => ({
          isDesktop: Boolean(window.suaronDesktop && window.suaronDesktop.isDesktop),
          hasTitleText: (document.body ? document.body.innerText : '').includes('SUARON AUCTION')
        }))()`,
        true
      )) as { isDesktop: boolean; hasTitleText: boolean };

      isDesktop = state.isDesktop;
      hasTitleText = state.hasTitleText;
      if (isDesktop && hasTitleText) {
        break;
      }
    } catch (err) {
      pageErrorRef.value =
        err instanceof Error ? err.message : 'DOM değerlendirme hatası.';
      break;
    }
    await delay(150);
  }

  const ok =
    healthStatus === 200 &&
    categoryCount === 10 &&
    minCategoryCharacterCount >= 1000 &&
    totalCharacters >= 10000 &&
    isDesktop &&
    hasTitleText &&
    consoleErrors.length === 0 &&
    pageErrorRef.value === null;

  return {
    ok,
    serverUrl,
    healthStatus,
    categoryCount,
    minCategoryCharacterCount,
    totalCharacters,
    isDesktop,
    hasTitleText,
    consoleErrors,
    pageError: pageErrorRef.value,
  };
}

let mainWindow: BrowserWindowType | null = null;
let serverBundle: SuaronServerBundle | null = null;
let closePromise: Promise<void> | null = null;
let isShuttingDown = false;

function closeServerSafely(): Promise<void> {
  if (closePromise) return closePromise;
  closePromise = (async () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.destroy();
      mainWindow = null;
    }
    if (serverBundle) {
      const bundle = serverBundle;
      serverBundle = null;
      bundle.io.disconnectSockets(true);
      const closing = bundle.close().catch((err) => {
        console.error('[SUARON DESKTOP] Sunucu kapatma hatası:', err);
      });
      bundle.httpServer.closeAllConnections();
      await Promise.race([closing, delay(2500)]);
    }
  })();
  return closePromise;
}

const smokeReportPath = process.env.SUARON_SMOKE_REPORT?.trim() ?? '';
const isSmokeMode = smokeReportPath.length > 0;
const gotSingleInstanceLock = isSmokeMode || app.requestSingleInstanceLock();

if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) {
        mainWindow.restore();
      }
      mainWindow.show();
      mainWindow.focus();
    }
  });

  app.on('window-all-closed', () => {
    app.quit();
  });

  app.on('before-quit', (event) => {
    if (isShuttingDown) return;
    isShuttingDown = true;
    event.preventDefault();
    void closeServerSafely().finally(() => {
      app.exit(0);
    });
  });

  app
    .whenReady()
    .then(async () => {
      nativeTheme.themeSource = 'dark';

      const dataDir = join(app.getPath('userData'), 'data');
      const dbPath = join(dataDir, 'suaron.db');
      const uploadsDir = join(dataDir, 'uploads');
      const portraitCacheDir = join(dataDir, 'portrait-cache');
      const clientDistDir = getClientDistDir();

      if (!existsSync(join(clientDistDir, 'index.html'))) {
        throw new Error(
          `Arayüz dosyaları bulunamadı: ${join(clientDistDir, 'index.html')}`
        );
      }

      const bundle = await createSuaronServer({
        dbPath,
        uploadsDir,
        portraitCacheDir,
        enableRemotePortraits: !isSmokeMode,
        clientDistDir,
        isProduction: false,
        corsOrigin: false,
        rateLimitMax: 1000,
      });
      serverBundle = bundle;

      const host = process.env.SUARON_DESKTOP_HOST?.trim() || '127.0.0.1';
      const boundPort = await bindServerPort(bundle.httpServer, host);
      const serverUrl = `http://${host}:${boundPort}`;
      const allowedOrigin = new URL(serverUrl).origin;

      Menu.setApplicationMenu(buildAppMenu(dataDir));

      const iconPath = join(app.getAppPath(), 'assets', 'icon.png');
      const win = new BrowserWindow({
        width: 1400,
        height: 900,
        minWidth: 960,
        minHeight: 680,
        center: true,
        show: false,
        backgroundColor: '#0B0D12',
        title: 'SUARON AUCTION — Broadcast Arena',
        autoHideMenuBar: true,
        icon: existsSync(iconPath) ? iconPath : undefined,
        webPreferences: {
          preload: join(__dirname, 'preload.cjs'),
          contextIsolation: true,
          nodeIntegration: false,
          sandbox: true,
        },
      });
      mainWindow = win;

      const consoleErrors: string[] = [];
      const pageErrorRef: { value: string | null } = { value: null };

      win.webContents.on('console-message', (details) => {
        if (details.level === 'error') {
          consoleErrors.push(details.message);
        }
      });

      win.webContents.on('render-process-gone', (_event, details) => {
        pageErrorRef.value = `render-process-gone: ${details.reason}`;
      });

      win.webContents.on('will-attach-webview', (event) => {
        event.preventDefault();
      });

      win.webContents.setWindowOpenHandler(({ url }) => {
        try {
          const parsed = new URL(url);
          if (parsed.protocol === 'https:') {
            void shell.openExternal(parsed.toString());
          }
        } catch {
          // ignore invalid external URLs
        }
        return { action: 'deny' };
      });

      win.webContents.on('will-navigate', (event, targetUrl) => {
        try {
          if (new URL(targetUrl).origin !== allowedOrigin) {
            event.preventDefault();
          }
        } catch {
          event.preventDefault();
        }
      });

      win.once('ready-to-show', () => {
        if (!isSmokeMode) {
          win.show();
        }
      });

      win.on('closed', () => {
        mainWindow = null;
      });

      win.webContents.on('did-fail-load', (_event, errorCode, errorDesc) => {
        pageErrorRef.value = `did-fail-load (${errorCode}): ${errorDesc}`;
      });

      await win.loadURL(serverUrl);

      if (isSmokeMode && smokeReportPath) {
        const report = await runSmokeChecks(
          win,
          serverUrl,
          consoleErrors,
          pageErrorRef
        );
        writeSmokeReport(smokeReportPath, report);
        isShuttingDown = true;
        await closeServerSafely();
        app.exit(report.ok ? 0 : 1);
      }
    })
    .catch(async (err) => {
      const message =
        err instanceof Error ? err.message : 'Bilinmeyen başlatma hatası.';
      console.error('[SUARON DESKTOP] Başlatma hatası:', err);

      if (isSmokeMode && smokeReportPath) {
        writeSmokeReport(smokeReportPath, {
          ok: false,
          serverUrl: '',
          healthStatus: null,
          categoryCount: 0,
          minCategoryCharacterCount: 0,
          totalCharacters: 0,
          isDesktop: false,
          hasTitleText: false,
          consoleErrors: [],
          pageError: message,
        });
      } else {
        dialog.showErrorBox(
          'SUARON AUCTION Başlatılamadı',
          `Masaüstü uygulaması başlatılırken bir hata oluştu:\n\n${message}`
        );
      }

      isShuttingDown = true;
      await closeServerSafely();
      app.exit(1);
    });
}
