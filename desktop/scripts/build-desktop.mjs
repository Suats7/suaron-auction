import { cpSync, existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { builtinModules } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import esbuild from 'esbuild';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const DESKTOP_ROOT = resolve(__dirname, '..');
const WORKSPACE_ROOT = resolve(DESKTOP_ROOT, '..');

const clientDistDir = join(WORKSPACE_ROOT, 'client', 'dist');
const clientIndexHtml = join(clientDistDir, 'index.html');
const rendererOutDir = join(DESKTOP_ROOT, 'renderer');
const distOutDir = join(DESKTOP_ROOT, 'dist');
const desktopPkg = JSON.parse(
  readFileSync(join(DESKTOP_ROOT, 'package.json'), 'utf8')
);
const appVersion = typeof desktopPkg.version === 'string' ? desktopPkg.version : '1.0.0';

if (!existsSync(clientIndexHtml)) {
  console.error(
    `[SUARON DESKTOP] İstemci derlemesi bulunamadı: ${clientIndexHtml}\nÖnce kökte "npm --workspace=client run build" çalıştırın.`
  );
  process.exit(1);
}

rmSync(rendererOutDir, { recursive: true, force: true });
mkdirSync(rendererOutDir, { recursive: true });
cpSync(clientDistDir, rendererOutDir, { recursive: true });

mkdirSync(distOutDir, { recursive: true });

const nodeBuiltins = builtinModules.flatMap((mod) =>
  mod.startsWith('node:') ? [mod] : [mod, `node:${mod}`]
);

await esbuild.build({
  entryPoints: [join(DESKTOP_ROOT, 'src', 'main.ts')],
  outfile: join(distOutDir, 'main.mjs'),
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  sourcemap: false,
  alias: {
    '@suaron/shared': join(WORKSPACE_ROOT, 'shared', 'src', 'index.ts'),
  },
  external: [
    'electron',
    'express',
    'socket.io',
    'cors',
    'helmet',
    'express-rate-limit',
    'zod',
    ...nodeBuiltins,
  ],
  define: {
    __SUARON_APP_VERSION__: JSON.stringify(appVersion),
  },
});

await esbuild.build({
  entryPoints: [join(DESKTOP_ROOT, 'src', 'preload.ts')],
  outfile: join(distOutDir, 'preload.cjs'),
  bundle: true,
  platform: 'node',
  format: 'cjs',
  target: 'node22',
  sourcemap: false,
  external: ['electron'],
  define: {
    __SUARON_APP_VERSION__: JSON.stringify(appVersion),
  },
});

console.log('[SUARON DESKTOP] Ana süreç, preload ve renderer kopyası hazırlandı.');
