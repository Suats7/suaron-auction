import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const DESKTOP_ROOT = resolve(__dirname, '..');

const unpackedDir = join(DESKTOP_ROOT, 'release', 'win-unpacked');
const exePath = join(unpackedDir, 'SUARON AUCTION.exe');

if (!existsSync(exePath)) {
  console.error(
    `[SUARON DESKTOP] Paketlenmiş uygulama bulunamadı: ${exePath}\nÖnce "npm run desktop:build" çalıştırın.`
  );
  process.exit(1);
}

const escapedExe = exePath.replace(/'/g, "''");
const escapedDir = unpackedDir.replace(/'/g, "''");

const psScript = `
$ErrorActionPreference = 'Stop'
$desktop = [Environment]::GetFolderPath('Desktop')
$lnkPath = Join-Path $desktop 'SUARON AUCTION.lnk'
$shell = New-Object -ComObject WScript.Shell
$shortcut = $shell.CreateShortcut($lnkPath)
$shortcut.TargetPath = '${escapedExe}'
$shortcut.WorkingDirectory = '${escapedDir}'
$shortcut.IconLocation = '${escapedExe},0'
$shortcut.Description = 'SUARON AUCTION — İnteraktif Açık Artırma Arenası'
$shortcut.Save()
Write-Output $lnkPath
`;

const encoded = Buffer.from(psScript, 'utf16le').toString('base64');
const out = execFileSync(
  'powershell.exe',
  ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', encoded],
  { encoding: 'utf8' }
).trim();

console.log(`[SUARON DESKTOP] Masaüstü kısayolu oluşturuldu: ${out}`);
