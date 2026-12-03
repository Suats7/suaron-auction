import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import electron from 'electron';

const { app, BrowserWindow } = electron;

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const DESKTOP_ROOT = resolve(__dirname, '..');
const WORKSPACE_ROOT = resolve(DESKTOP_ROOT, '..');
const SVG_PATH = join(WORKSPACE_ROOT, 'client', 'public', 'icons', 'icon.svg');
const ASSETS_DIR = join(DESKTOP_ROOT, 'assets');

const SIZES = [512, 256, 128, 64, 48, 32, 24, 16];
const ICO_SIZES = [16, 24, 32, 48, 64, 128, 256];

function buildIcoBuffer(entries) {
  const headerSize = 6;
  const dirEntrySize = 16;
  const header = Buffer.alloc(headerSize);
  header.writeUInt16LE(0, 0); // Reserved
  header.writeUInt16LE(1, 2); // Type: 1 = ICO
  header.writeUInt16LE(entries.length, 4);

  const dirBuffers = [];
  const dataBuffers = [];
  let offset = headerSize + dirEntrySize * entries.length;

  for (const { size, buffer } of entries) {
    const entry = Buffer.alloc(dirEntrySize);
    const dim = size >= 256 ? 0 : size;
    entry.writeUInt8(dim, 0); // Width
    entry.writeUInt8(dim, 1); // Height
    entry.writeUInt8(0, 2); // Color palette count
    entry.writeUInt8(0, 3); // Reserved
    entry.writeUInt16LE(1, 4); // Color planes
    entry.writeUInt16LE(32, 6); // Bits per pixel
    entry.writeUInt32LE(buffer.length, 8); // Image size in bytes
    entry.writeUInt32LE(offset, 12); // Offset from start of file
    dirBuffers.push(entry);
    dataBuffers.push(buffer);
    offset += buffer.length;
  }

  return Buffer.concat([header, ...dirBuffers, ...dataBuffers]);
}

app.disableHardwareAcceleration();

async function run() {
  const svgMarkup = readFileSync(SVG_PATH, 'utf8');
  mkdirSync(ASSETS_DIR, { recursive: true });

  await app.whenReady();

  const win = new BrowserWindow({
    width: 600,
    height: 600,
    show: false,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  await win.loadURL('data:text/html;charset=utf-8,<!doctype html><html><body></body></html>');

  const pngBySize = new Map();

  for (const size of SIZES) {
    const base64 = await win.webContents.executeJavaScript(
      `(() => new Promise((resolve, reject) => {
        const svg = ${JSON.stringify(svgMarkup)};
        const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const img = new Image();
        img.onload = () => {
          try {
            const canvas = document.createElement('canvas');
            canvas.width = ${size};
            canvas.height = ${size};
            const ctx = canvas.getContext('2d');
            if (!ctx) {
              URL.revokeObjectURL(url);
              reject(new Error('Canvas 2D context missing'));
              return;
            }
            ctx.clearRect(0, 0, ${size}, ${size});
            ctx.drawImage(img, 0, 0, ${size}, ${size});
            const dataUrl = canvas.toDataURL('image/png');
            URL.revokeObjectURL(url);
            resolve(dataUrl.replace(/^data:image\\/png;base64,/, ''));
          } catch (err) {
            URL.revokeObjectURL(url);
            reject(err);
          }
        };
        img.onerror = () => {
          URL.revokeObjectURL(url);
          reject(new Error('SVG failed to decode'));
        };
        img.src = url;
      }))()`,
      true
    );
    pngBySize.set(size, Buffer.from(base64, 'base64'));
  }

  const icon512 = pngBySize.get(512);
  if (!icon512) {
    throw new Error('512x512 PNG üretilemedi.');
  }

  const pngPath = join(ASSETS_DIR, 'icon.png');
  writeFileSync(pngPath, icon512);

  const icoEntries = ICO_SIZES.map((size) => {
    const buffer = pngBySize.get(size);
    if (!buffer) throw new Error(`${size}x${size} PNG eksik.`);
    return { size, buffer };
  });

  const icoPath = join(ASSETS_DIR, 'icon.ico');
  writeFileSync(icoPath, buildIcoBuffer(icoEntries));

  console.log(`[SUARON DESKTOP] İkonlar üretildi: ${pngPath}, ${icoPath}`);
  win.destroy();
  app.exit(0);
}

run().catch((err) => {
  console.error('[SUARON DESKTOP] İkon üretme hatası:', err);
  app.exit(1);
});
