import { execFile } from 'child_process';
import fs from 'fs';
import path from 'path';
import { promisify } from 'util';
import zlib from 'zlib';

const execFileAsync = promisify(execFile);

export type DesktopArtifactId =
  | 'linux-installer'
  | 'linux-deb'
  | 'portable-tar-gz'
  | 'windows-zip'
  | 'linux-launcher'
  | 'windows-launcher'
  | 'macos-launcher';

interface ZipEntry {
  name: string;
  data: Buffer;
  mode?: number;
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function buildZipBuffer(entries: ZipEntry[]): Buffer {
  const localChunks: Buffer[] = [];
  const centralChunks: Buffer[] = [];
  let offset = 0;

  const now = new Date();
  const dosTime =
    ((now.getHours() & 0x1f) << 11) |
    ((now.getMinutes() & 0x3f) << 5) |
    ((now.getSeconds() >> 1) & 0x1f);
  const dosDate =
    (((Math.max(1980, now.getFullYear()) - 1980) & 0x7f) << 9) |
    (((now.getMonth() + 1) & 0x0f) << 5) |
    (now.getDate() & 0x1f);

  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name.replace(/\\/g, '/'), 'utf8');
    const uncompressed = entry.data;
    const compressed = zlib.deflateRawSync(uncompressed, { level: 6 });
    const crc = crc32(uncompressed);

    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4);
    localHeader.writeUInt16LE(0x0800, 6);
    localHeader.writeUInt16LE(8, 8);
    localHeader.writeUInt16LE(dosTime, 10);
    localHeader.writeUInt16LE(dosDate, 12);
    localHeader.writeUInt32LE(crc, 14);
    localHeader.writeUInt32LE(compressed.length, 18);
    localHeader.writeUInt32LE(uncompressed.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28);

    localChunks.push(localHeader, nameBuf, compressed);

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE((3 << 8) | 20, 4);
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt16LE(0x0800, 8);
    centralHeader.writeUInt16LE(8, 10);
    centralHeader.writeUInt16LE(dosTime, 12);
    centralHeader.writeUInt16LE(dosDate, 14);
    centralHeader.writeUInt32LE(crc, 16);
    centralHeader.writeUInt32LE(compressed.length, 20);
    centralHeader.writeUInt32LE(uncompressed.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30);
    centralHeader.writeUInt16LE(0, 32);
    centralHeader.writeUInt16LE(0, 34);
    centralHeader.writeUInt16LE(0, 36);
    const unixMode = (entry.mode ?? 0o100644) << 16;
    centralHeader.writeUInt32LE(unixMode >>> 0, 38);
    centralHeader.writeUInt32LE(offset, 42);

    centralChunks.push(centralHeader, nameBuf);
    offset += localHeader.length + nameBuf.length + compressed.length;
  }

  const centralDir = Buffer.concat(centralChunks);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralDir.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localChunks, centralDir, eocd]);
}

function createTarHeader(
  filePath: string,
  size: number,
  mode: number,
  isDir = false,
  ownerName = 'root'
): Buffer {
  const header = Buffer.alloc(512, 0);
  const cleanName = filePath.replace(/\\/g, '/').slice(0, 99);
  header.write(cleanName, 0, 'utf8');
  header.write(mode.toString(8).padStart(7, '0') + '\0', 100, 'ascii');
  header.write('0000000\0', 108, 'ascii');
  header.write('0000000\0', 116, 'ascii');
  header.write(size.toString(8).padStart(11, '0') + '\0', 124, 'ascii');
  const mtime = Math.floor(Date.now() / 1000);
  header.write(mtime.toString(8).padStart(11, '0') + '\0', 136, 'ascii');
  header.write('        ', 148, 'ascii');
  header.write(isDir ? '5' : '0', 156, 'ascii');
  header.write('ustar\0', 257, 'ascii');
  header.write('00', 263, 'ascii');
  header.write(ownerName, 265, 'ascii');
  header.write(ownerName, 297, 'ascii');

  let sum = 0;
  for (let i = 0; i < 512; i++) {
    sum += header[i];
  }
  header.write(sum.toString(8).padStart(6, '0') + '\0 ', 148, 'ascii');
  return header;
}

function buildTarGzBuffer(entries: ZipEntry[]): Buffer {
  const chunks: Buffer[] = [];
  for (const entry of entries) {
    const mode = entry.mode ?? 0o644;
    const header = createTarHeader(entry.name, entry.data.length, mode, false);
    chunks.push(header);
    if (entry.data.length > 0) {
      chunks.push(entry.data);
      const rem = entry.data.length % 512;
      if (rem !== 0) {
        chunks.push(Buffer.alloc(512 - rem, 0));
      }
    }
  }
  chunks.push(Buffer.alloc(1024, 0));
  return zlib.gzipSync(Buffer.concat(chunks), { level: 6 });
}

function buildArEntry(filename: string, data: Buffer, mode = '100644'): Buffer {
  const header = Buffer.alloc(60, 0x20);
  const nameField = (filename.endsWith('/') ? filename : `${filename}`).slice(0, 16);
  header.write(nameField, 0, 'ascii');
  header.write(String(Math.floor(Date.now() / 1000)).slice(0, 12), 16, 'ascii');
  header.write('0', 28, 'ascii');
  header.write('0', 34, 'ascii');
  header.write(mode.slice(0, 8), 40, 'ascii');
  header.write(String(data.length).slice(0, 10), 48, 'ascii');
  header.write('`\n', 58, 'ascii');
  const pad = data.length % 2 === 1 ? Buffer.from('\n', 'ascii') : Buffer.alloc(0);
  return Buffer.concat([header, data, pad]);
}

function buildDebPackage(appEntries: ZipEntry[], iconSvg: Buffer): Buffer {
  const installPrefix = './opt/wifilink-desktop';
  const dataEntries: ZipEntry[] = appEntries.map((entry) => ({
    name: `${installPrefix}/${entry.name.replace(/^wifilink-desktop\//, '')}`,
    data: entry.data,
    mode: entry.mode ?? 0o644,
  }));

  const desktopEntry = `[Desktop Entry]
Name=WiFiLink Remote Access
Comment=Wi-Fi, Hotspot & LAN Remote Desktop, Screen Control and File Manager
Exec=/opt/wifilink-desktop/start-linux.sh
Icon=wifilink
Terminal=false
Type=Application
Categories=Network;RemoteAccess;Utility;
`;

  const cliWrapper = `#!/usr/bin/env bash
exec /opt/wifilink-desktop/start-linux.sh "$@"
`;

  dataEntries.push(
    {
      name: './usr/share/applications/wifilink.desktop',
      data: Buffer.from(desktopEntry, 'utf8'),
      mode: 0o644,
    },
    {
      name: './usr/share/icons/hicolor/scalable/apps/wifilink.svg',
      data: iconSvg,
      mode: 0o644,
    },
    {
      name: './usr/local/bin/wifilink',
      data: Buffer.from(cliWrapper, 'utf8'),
      mode: 0o755,
    }
  );

  const dataTarGz = buildTarGzBuffer(dataEntries);
  const installedKb = Math.max(
    1,
    Math.ceil(dataEntries.reduce((acc, item) => acc + item.data.length, 0) / 1024)
  );

  const controlFile = `Package: wifilink-desktop
Version: 1.0.0
Section: net
Priority: optional
Architecture: all
Depends: nodejs (>= 18.0.0) | nodejs
Recommends: xdotool, ydotool, wtype, ffmpeg, scrot, grim
Maintainer: WiFiLink <support@wifilink.local>
Installed-Size: ${installedKb}
Description: WiFiLink Remote Access & LAN File Manager
 Cross-platform desktop companion for WiFiLink Android devices over shared
 Wi-Fi, mobile hotspot, or Ethernet LAN using TLS 49152 and UDP 47899.
`;

  const postinst = `#!/usr/bin/env bash
set -e
chmod +x /opt/wifilink-desktop/start-linux.sh /usr/local/bin/wifilink || true
if command -v update-desktop-database >/dev/null 2>&1; then
  update-desktop-database /usr/share/applications >/dev/null 2>&1 || true
fi
echo "WiFiLink Desktop capability check:"
echo "  Session: \${XDG_SESSION_TYPE:-unknown} (DISPLAY=\${DISPLAY:-unset}, WAYLAND_DISPLAY=\${WAYLAND_DISPLAY:-unset})"
for bin in node xdotool ydotool ydotoold wtype ffmpeg scrot grim; do
  if command -v "$bin" >/dev/null 2>&1; then
    echo "  [OK] $bin -> $(command -v "$bin")"
  else
    echo "  [MISSING] $bin"
  fi
done
if [ -e /dev/uinput ]; then
  echo "  /dev/uinput permissions: $(ls -l /dev/uinput 2>/dev/null || echo present)"
fi
exit 0
`;

  const controlTarGz = buildTarGzBuffer([
    { name: './control', data: Buffer.from(controlFile, 'utf8'), mode: 0o644 },
    { name: './postinst', data: Buffer.from(postinst, 'utf8'), mode: 0o755 },
  ]);

  return Buffer.concat([
    Buffer.from('!<arch>\n', 'ascii'),
    buildArEntry('debian-binary', Buffer.from('2.0\n', 'ascii')),
    buildArEntry('control.tar.gz', controlTarGz),
    buildArEntry('data.tar.gz', dataTarGz),
  ]);
}

function getLatestMtimeRecursive(targetPath: string): number {
  if (!fs.existsSync(targetPath)) return 0;
  const st = fs.statSync(targetPath);
  if (st.isFile()) return st.mtimeMs;
  if (!st.isDirectory()) return 0;
  let newest = st.mtimeMs;
  for (const item of fs.readdirSync(targetPath, { withFileTypes: true })) {
    if (item.name === 'node_modules' || item.name === 'dist' || item.name === 'dist-desktop') continue;
    const childMtime = getLatestMtimeRecursive(path.join(targetPath, item.name));
    if (childMtime > newest) newest = childMtime;
  }
  return newest;
}

function collectFilesRecursive(dir: string, prefix: string, out: ZipEntry[]) {
  if (!fs.existsSync(dir)) return;
  for (const item of fs.readdirSync(dir, { withFileTypes: true })) {
    if (item.name === 'aistudio') continue;
    const abs = path.join(dir, item.name);
    const rel = `${prefix}/${item.name}`;
    if (item.isDirectory()) {
      collectFilesRecursive(abs, rel, out);
    } else if (item.isFile()) {
      out.push({ name: rel, data: fs.readFileSync(abs), mode: 0o644 });
    }
  }
}

function buildDesktopScripts(defaultPort = 3000) {
  const startLinux = `#!/usr/bin/env bash
set -euo pipefail
APP_DIR="$(cd "$(dirname "$0")" && pwd)"
PORT="\${PORT:-${defaultPort}}"

export PATH="$HOME/.local/bin:/usr/local/bin:$PATH"
if [ -s "$HOME/.nvm/nvm.sh" ] && ! command -v node >/dev/null 2>&1; then
  # shellcheck disable=SC1090
  . "$HOME/.nvm/nvm.sh" >/dev/null 2>&1 || true
fi

if ! command -v node >/dev/null 2>&1; then
  echo "Node.js 18+ is required."
  if command -v apt-get >/dev/null 2>&1; then
    echo "Run: sudo apt-get update && sudo apt-get install -y nodejs"
  elif command -v dnf >/dev/null 2>&1; then
    echo "Run: sudo dnf install -y nodejs"
  elif command -v pacman >/dev/null 2>&1; then
    echo "Run: sudo pacman -S --noconfirm nodejs"
  elif command -v zypper >/dev/null 2>&1; then
    echo "Run: sudo zypper install -y nodejs"
  elif command -v apk >/dev/null 2>&1; then
    echo "Run: sudo apk add --no-cache nodejs"
  fi
  exit 1
fi

cd "$APP_DIR"
export NODE_ENV=production
export PORT="$PORT"

if [ "\${XDG_SESSION_TYPE:-}" = "wayland" ] || [ -n "\${WAYLAND_DISPLAY:-}" ]; then
  if ! command -v ydotool >/dev/null 2>&1; then
    echo "Tip: Wayland detected. Install ydotool + wtype (and grim) for OS-wide pointer, keyboard & screen share."
  elif [ -e /dev/uinput ] && [ ! -w /dev/uinput ]; then
    echo "Tip: /dev/uinput is not writable by $(id -un). Add user to 'input' group + udev rule so ydotool can control Wayland pointer/keys."
  fi
elif ! command -v xdotool >/dev/null 2>&1; then
  echo "Tip: Install xdotool (and ffmpeg or scrot) for OS-wide remote cursor, keyboard & native screen share."
fi

if ! (command -v curl >/dev/null 2>&1 && curl -fsS "http://127.0.0.1:\${PORT}/api/health" >/dev/null 2>&1); then
  nohup node "$APP_DIR/wifilink-server.cjs" > "$APP_DIR/wifilink.log" 2>&1 &
  SERVER_PID=$!
  echo "Starting WiFiLink Desktop (PID $SERVER_PID) on port $PORT..."
  for _ in $(seq 1 30); do
    if command -v curl >/dev/null 2>&1 && curl -fsS "http://127.0.0.1:\${PORT}/api/health" >/dev/null 2>&1; then
      break
    fi
    sleep 0.35
  done
fi

find_chromium_browser() {
  local candidates=(
    "/opt/brave-origin-bin/brave"
    "/opt/brave.com/brave/brave"
    "/usr/bin/brave-browser"
    "/usr/bin/brave"
    "brave-browser"
    "brave"
    "google-chrome"
    "google-chrome-stable"
    "chromium"
    "chromium-browser"
    "microsoft-edge"
    "microsoft-edge-stable"
    "vivaldi-stable"
    "opera"
  )
  for candidate in "\${candidates[@]}"; do
    if [[ "$candidate" == /* ]]; then
      if [ -x "$candidate" ]; then
        echo "$candidate"
        return 0
      fi
    elif command -v "$candidate" >/dev/null 2>&1; then
      command -v "$candidate"
      return 0
    fi
  done
  return 1
}

URL="http://127.0.0.1:\${PORT}"
BROWSER_BIN="$(find_chromium_browser || true)"
if [ -n "$BROWSER_BIN" ]; then
  echo "Launching WiFiLink in chromeless app mode via $BROWSER_BIN..."
  nohup "$BROWSER_BIN" --app="$URL" --new-window >/dev/null 2>&1 &
  exit 0
fi

echo "Warning: No Chromium/Brave browser found for chromeless --app window (checked /opt/brave-origin-bin/brave, brave-browser, google-chrome, chromium, microsoft-edge)."
if command -v xdg-open >/dev/null 2>&1; then
  echo "Falling back to xdg-open $URL"
  xdg-open "$URL" >/dev/null 2>&1 &
else
  echo "WiFiLink Desktop is live at $URL"
fi
`;

  const startMac = `#!/usr/bin/env bash
set -euo pipefail
APP_DIR="$(cd "$(dirname "$0")" && pwd)"
PORT="\${PORT:-${defaultPort}}"

if ! command -v node >/dev/null 2>&1; then
  echo "Node.js 18+ not found. Install via Homebrew (brew install node) or https://nodejs.org"
  read -r -p "Press Enter to exit..."
  exit 1
fi

cd "$APP_DIR"
export NODE_ENV=production
export PORT="$PORT"
nohup node "$APP_DIR/wifilink-server.cjs" > "$APP_DIR/wifilink.log" 2>&1 &
sleep 1.2
URL="http://127.0.0.1:\${PORT}"
if [ -d "/Applications/Google Chrome.app" ]; then
  open -na "Google Chrome" --args --app="$URL"
elif [ -d "/Applications/Microsoft Edge.app" ]; then
  open -na "Microsoft Edge" --args --app="$URL"
else
  open "$URL"
fi
`;

  const startWindowsBat = `@echo off
setlocal
set "APP_DIR=%~dp0"
if not defined PORT set "PORT=${defaultPort}"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js 18+ is required. Opening nodejs.org download page...
  start "" "https://nodejs.org/en/download"
  pause
  exit /b 1
)
cd /d "%APP_DIR%"
set "NODE_ENV=production"
start "WiFiLink Desktop Server" /min cmd /c "node "%APP_DIR%wifilink-server.cjs""
timeout /t 2 /nobreak >nul
set "URL=http://127.0.0.1:%PORT%"
if exist "%ProgramFiles(x86)%\\Microsoft\\Edge\\Application\\msedge.exe" (
  start "" "%ProgramFiles(x86)%\\Microsoft\\Edge\\Application\\msedge.exe" --app=%URL%
) else if exist "%ProgramFiles%\\Google\\Chrome\\Application\\chrome.exe" (
  start "" "%ProgramFiles%\\Google\\Chrome\\Application\\chrome.exe" --app=%URL%
) else (
  start "" "%URL%"
)
endlocal
`;

  const startWindowsPs1 = `$ErrorActionPreference = "Stop"
$AppDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$Port = if ($env:PORT) { $env:PORT } else { "${defaultPort}" }
if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  Write-Host "Node.js 18+ is required. Download from https://nodejs.org" -ForegroundColor Yellow
  Start-Process "https://nodejs.org/en/download"
  exit 1
}
$env:NODE_ENV = "production"
$env:PORT = $Port
Start-Process -FilePath "node" -ArgumentList "\`"$AppDir\\wifilink-server.cjs\`"" -WorkingDirectory $AppDir -WindowStyle Minimized
Start-Sleep -Seconds 2
$Url = "http://127.0.0.1:$Port"
$Edge = "$env:ProgramFiles(x86)\\Microsoft\\Edge\\Application\\msedge.exe"
$Chrome = "$env:ProgramFiles\\Google\\Chrome\\Application\\chrome.exe"
if (Test-Path $Edge) {
  Start-Process $Edge "--app=$Url"
} elseif (Test-Path $Chrome) {
  Start-Process $Chrome "--app=$Url"
} else {
  Start-Process $Url
}
`;

  const iconSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" fill="none">
  <rect width="64" height="64" rx="16" fill="#0B1120"/>
  <path d="M14 27C24 17 40 17 50 27" stroke="#38BDF8" stroke-width="5" stroke-linecap="round"/>
  <path d="M21 35C27 29 37 29 43 35" stroke="#2B7FFF" stroke-width="5" stroke-linecap="round"/>
  <circle cx="32" cy="45" r="4.5" fill="#38BDF8"/>
</svg>
`;

  const readmeTxt = `WiFiLink Desktop - Universal Cross-Platform Runtime
====================================================

Supported Systems:
- Linux (Any distro: Ubuntu, Debian, Mint, Pop!_OS, Fedora, Arch, Manjaro, openSUSE, Kali, Alpine | x64 & ARM64)
- Windows (Windows 10 / 11 / Server | x64 & ARM64)
- macOS (Apple Silicon M1-M4 & Intel)

Quick Start:
1. Ensure Node.js 18+ is installed (https://nodejs.org or distro package manager).
2. Run the launcher for your OS:
   - Linux:   chmod +x start-linux.sh && ./start-linux.sh
   - Windows: Double-click start-windows.bat (or run start-windows.ps1)
   - macOS:   Double-click start-macos.command (or chmod +x start-macos.command && ./start-macos.command)
3. Connect phones/laptops to the same Wi-Fi router, Mobile Hotspot, or Ethernet LAN:
   - Desktop Dashboard: http://<YOUR_LAN_IP>:3000/
   - Encrypted TLS WireProtocol Port: TCP 49152
   - Auto-Discovery Beacon Port: UDP 47899
`;

  return {
    startLinux,
    startMac,
    startWindowsBat,
    startWindowsPs1,
    iconSvg,
    readmeTxt,
  };
}

let cachedBundleReadyMs = 0;
let cachedBundlePromise: Promise<void> | null = null;

export async function ensureDesktopBuildReady(workspaceRoot: string): Promise<{
  distDir: string;
  serverBundlePath: string;
}> {
  const distDir = path.join(workspaceRoot, 'dist');
  const distIndex = path.join(distDir, 'index.html');
  const outDir = path.join(workspaceRoot, 'dist-desktop');
  const serverBundlePath = path.join(outDir, 'wifilink-server.cjs');
  const serverEntry = path.join(workspaceRoot, 'server.ts');

  const clientSrcMtime = Math.max(
    getLatestMtimeRecursive(path.join(workspaceRoot, 'src')),
    getLatestMtimeRecursive(path.join(workspaceRoot, 'index.html'))
  );
  const serverSrcMtime = Math.max(
    getLatestMtimeRecursive(serverEntry),
    getLatestMtimeRecursive(path.join(workspaceRoot, 'server'))
  );

  const distMtime = fs.existsSync(distIndex) ? fs.statSync(distIndex).mtimeMs : 0;
  const distFresh = distMtime > 0 && distMtime >= clientSrcMtime;
  const bundleMtime = fs.existsSync(serverBundlePath) ? fs.statSync(serverBundlePath).mtimeMs : 0;
  const bundleFresh =
    bundleMtime > 0 &&
    bundleMtime >= serverSrcMtime &&
    Date.now() - cachedBundleReadyMs < 300_000;

  if (distFresh && bundleFresh) {
    return { distDir, serverBundlePath };
  }

  if (!cachedBundlePromise) {
    cachedBundlePromise = (async () => {
      fs.mkdirSync(outDir, { recursive: true });
      if (!distFresh) {
        const viteBin = path.join(workspaceRoot, 'node_modules', '.bin', 'vite');
        await execFileAsync(viteBin, ['build'], { cwd: workspaceRoot, timeout: 120_000 });
      }
      if (!bundleFresh) {
        const esbuildBin = path.join(workspaceRoot, 'node_modules', '.bin', 'esbuild');
        await execFileAsync(
          esbuildBin,
          [
            serverEntry,
            '--bundle',
            '--platform=node',
            '--format=cjs',
            '--target=node18',
            '--external:vite',
            '--minify',
            `--outfile=${serverBundlePath}`,
          ],
          { cwd: workspaceRoot, timeout: 60_000 }
        );
      }
      cachedBundleReadyMs = Date.now();
    })().finally(() => {
      cachedBundlePromise = null;
    });
  }

  await cachedBundlePromise;
  return { distDir, serverBundlePath };
}

export async function generateDesktopArtifact(
  artifactId: DesktopArtifactId,
  workspaceRoot: string,
  lanUrl: string
): Promise<{ filename: string; mimeType: string; content: Buffer }> {
  const scripts = buildDesktopScripts(3000);

  if (artifactId === 'linux-launcher') {
    const script = `#!/usr/bin/env bash
# WiFiLink Desktop Quick Window Launcher (Linux any distro)
set -euo pipefail
URL="\${1:-${lanUrl}}"
candidates=(
  "/opt/brave-origin-bin/brave"
  "/opt/brave.com/brave/brave"
  "/usr/bin/brave-browser"
  "/usr/bin/brave"
  "brave-browser"
  "brave"
  "google-chrome"
  "google-chrome-stable"
  "chromium"
  "chromium-browser"
  "microsoft-edge"
  "microsoft-edge-stable"
  "vivaldi-stable"
  "opera"
)
for browser in "\${candidates[@]}"; do
  if [[ "$browser" == /* ]]; then
    if [ -x "$browser" ]; then
      exec "$browser" --app="$URL" --new-window
    fi
  elif command -v "$browser" >/dev/null 2>&1; then
    exec "$(command -v "$browser")" --app="$URL" --new-window
  fi
done
echo "Warning: No Chromium/Brave browser found for chromeless --app mode; falling back to xdg-open." >&2
if command -v xdg-open >/dev/null 2>&1; then
  exec xdg-open "$URL"
fi
echo "Open WiFiLink manually in your browser at: $URL" >&2
exit 1
`;
    return {
      filename: 'wifilink-linux-window.sh',
      mimeType: 'application/x-sh',
      content: Buffer.from(script, 'utf8'),
    };
  }

  if (artifactId === 'windows-launcher') {
    const bat = `@echo off
set "URL=${lanUrl}"
if exist "%ProgramFiles(x86)%\\Microsoft\\Edge\\Application\\msedge.exe" (
  start "" "%ProgramFiles(x86)%\\Microsoft\\Edge\\Application\\msedge.exe" --app=%URL%
) else if exist "%ProgramFiles%\\Google\\Chrome\\Application\\chrome.exe" (
  start "" "%ProgramFiles%\\Google\\Chrome\\Application\\chrome.exe" --app=%URL%
) else (
  start "" "%URL%"
)
`;
    return {
      filename: 'wifilink-windows-window.bat',
      mimeType: 'application/x-msdos-program',
      content: Buffer.from(bat, 'utf8'),
    };
  }

  if (artifactId === 'macos-launcher') {
    const cmd = `#!/usr/bin/env bash
URL="${lanUrl}"
if [ -d "/Applications/Google Chrome.app" ]; then
  open -na "Google Chrome" --args --app="$URL"
elif [ -d "/Applications/Microsoft Edge.app" ]; then
  open -na "Microsoft Edge" --args --app="$URL"
else
  open "$URL"
fi
`;
    return {
      filename: 'wifilink-macos-window.command',
      mimeType: 'application/octet-stream',
      content: Buffer.from(cmd, 'utf8'),
    };
  }

  const { distDir, serverBundlePath } = await ensureDesktopBuildReady(workspaceRoot);
  const rootFolder = 'wifilink-desktop';
  const entries: ZipEntry[] = [
    { name: `${rootFolder}/wifilink-server.cjs`, data: fs.readFileSync(serverBundlePath), mode: 0o644 },
    { name: `${rootFolder}/start-linux.sh`, data: Buffer.from(scripts.startLinux, 'utf8'), mode: 0o755 },
    { name: `${rootFolder}/start-macos.command`, data: Buffer.from(scripts.startMac, 'utf8'), mode: 0o755 },
    { name: `${rootFolder}/start-windows.bat`, data: Buffer.from(scripts.startWindowsBat, 'utf8'), mode: 0o755 },
    { name: `${rootFolder}/start-windows.ps1`, data: Buffer.from(scripts.startWindowsPs1, 'utf8'), mode: 0o644 },
    { name: `${rootFolder}/wifilink-icon.svg`, data: Buffer.from(scripts.iconSvg, 'utf8'), mode: 0o644 },
    { name: `${rootFolder}/README.txt`, data: Buffer.from(scripts.readmeTxt, 'utf8'), mode: 0o644 },
  ];
  collectFilesRecursive(distDir, `${rootFolder}/dist`, entries);

  if (artifactId === 'windows-zip') {
    return {
      filename: 'wifilink-desktop-windows-all.zip',
      mimeType: 'application/zip',
      content: buildZipBuffer(entries),
    };
  }

  if (artifactId === 'linux-deb') {
    return {
      filename: 'wifilink-desktop_1.0.0_all.deb',
      mimeType: 'application/vnd.debian.binary-package',
      content: buildDebPackage(entries, Buffer.from(scripts.iconSvg, 'utf8')),
    };
  }

  const tarGz = buildTarGzBuffer(entries);
  if (artifactId === 'portable-tar-gz') {
    return {
      filename: 'wifilink-desktop-linux-macos.tar.gz',
      mimeType: 'application/gzip',
      content: tarGz,
    };
  }

  // Self-extracting Linux Installer (.sh) compatible with every distro
  const payloadB64 = tarGz.toString('base64').replace(/.{1,76}/g, '$&\n');
  const installerHeader = `#!/usr/bin/env bash
set -euo pipefail

INSTALL_DIR="\${HOME}/.local/share/wifilink-desktop"
APP_DIR="\${INSTALL_DIR}/wifilink-desktop"
DESKTOP_DIR="\${HOME}/.local/share/applications"
BIN_DIR="\${HOME}/.local/bin"

echo "=== WiFiLink Desktop Universal Linux Installer ==="

IS_WAYLAND=0
if [ "\${XDG_SESSION_TYPE:-}" = "wayland" ] || [ -n "\${WAYLAND_DISPLAY:-}" ]; then
  IS_WAYLAND=1
fi

NEED_DEPS=0
for required_bin in node xdotool scrot; do
  if ! command -v "$required_bin" >/dev/null 2>&1; then
    NEED_DEPS=1
  fi
done
if [ "$IS_WAYLAND" -eq 1 ]; then
  if ! command -v ydotool >/dev/null 2>&1 || ! command -v wtype >/dev/null 2>&1 || ! command -v grim >/dev/null 2>&1; then
    NEED_DEPS=1
  fi
fi

run_pkg_install() {
  local pm="$1"
  shift
  local prefix=()
  if [ "\${EUID:-$(id -u)}" -ne 0 ]; then
    if ! command -v sudo >/dev/null 2>&1; then
      echo "ERROR: Root privileges (sudo) are required to install missing packages via $pm, but sudo was not found." >&2
      echo "Run manually as root: $pm $*" >&2
      return 1
    fi
    if sudo -n true >/dev/null 2>&1 || [ -t 0 ]; then
      prefix=(sudo)
    else
      echo "ERROR: Non-interactive shell cannot prompt for sudo password while installing via $pm." >&2
      echo "Run manually in a terminal: sudo $pm $*" >&2
      return 1
    fi
  fi

  if ! "\${prefix[@]}" "$pm" "$@"; then
    local rc=$?
    echo "ERROR: Package installation command failed (exit code $rc): \${prefix[*]} $pm $*" >&2
    return $rc
  fi
  return 0
}

INSTALL_WARNINGS=()
if [ "$NEED_DEPS" -eq 1 ]; then
  if command -v apt-get >/dev/null 2>&1; then
    echo "Installing runtime & OS desktop control tools (nodejs, xdotool, ydotool, wtype, ffmpeg, scrot, grim) via apt-get..."
    if ! run_pkg_install apt-get update || ! run_pkg_install apt-get install -y nodejs xdotool ydotool wtype ffmpeg scrot grim; then
      INSTALL_WARNINGS+=("apt-get install had errors; run manually: sudo apt-get update && sudo apt-get install -y nodejs xdotool ydotool wtype ffmpeg scrot grim")
    fi
  elif command -v dnf >/dev/null 2>&1; then
    echo "Installing runtime & OS desktop control tools via dnf..."
    if ! run_pkg_install dnf install -y nodejs xdotool ydotool wtype ffmpeg scrot grim; then
      INSTALL_WARNINGS+=("dnf install had errors; run manually: sudo dnf install -y nodejs xdotool ydotool wtype ffmpeg scrot grim")
    fi
  elif command -v pacman >/dev/null 2>&1; then
    echo "Installing runtime & OS desktop control tools via pacman..."
    if ! run_pkg_install pacman -S --noconfirm --needed nodejs xdotool ydotool wtype ffmpeg scrot grim; then
      INSTALL_WARNINGS+=("pacman install had errors; run manually: sudo pacman -S --needed nodejs xdotool ydotool wtype ffmpeg scrot grim")
    fi
  elif command -v zypper >/dev/null 2>&1; then
    echo "Installing runtime & OS desktop control tools via zypper..."
    if ! run_pkg_install zypper install -y nodejs xdotool ydotool wtype ffmpeg scrot grim; then
      INSTALL_WARNINGS+=("zypper install had errors; run manually: sudo zypper install -y nodejs xdotool ydotool wtype ffmpeg scrot grim")
    fi
  elif command -v apk >/dev/null 2>&1; then
    echo "Installing runtime & OS desktop control tools via apk..."
    if ! run_pkg_install apk add --no-cache nodejs xdotool ydotool wtype ffmpeg scrot grim; then
      INSTALL_WARNINGS+=("apk add had errors; run manually: sudo apk add --no-cache nodejs xdotool ydotool wtype ffmpeg scrot grim")
    fi
  else
    INSTALL_WARNINGS+=("Unsupported package manager; ensure nodejs 18+, xdotool, ydotool, wtype, ffmpeg, scrot, grim are installed.")
  fi
fi

if ! command -v node >/dev/null 2>&1; then
  echo "FATAL: Node.js 18+ could not be installed automatically. Aborting installer." >&2
  for w in "\${INSTALL_WARNINGS[@]:-}"; do
    [ -n "$w" ] && echo "  - $w" >&2
  done
  exit 1
fi

mkdir -p "$INSTALL_DIR" "$DESKTOP_DIR" "$BIN_DIR"
ARCHIVE_LINE="$(awk '/^__WIFILINK_TAR_GZ_BELOW__$/ {print NR + 1; exit 0;}' "$0")"
tail -n +"$ARCHIVE_LINE" "$0" | base64 -d | tar -xzf - -C "$INSTALL_DIR"
chmod +x "$APP_DIR/start-linux.sh" "$APP_DIR/start-macos.command"

cat > "$DESKTOP_DIR/wifilink.desktop" <<EOF
[Desktop Entry]
Name=WiFiLink Remote Access
Comment=Wi-Fi, Hotspot & LAN Remote Desktop and File Relay
Exec="$APP_DIR/start-linux.sh"
Icon=$APP_DIR/wifilink-icon.svg
Terminal=false
Type=Application
Categories=Network;RemoteAccess;Utility;
EOF

ln -sf "$APP_DIR/start-linux.sh" "$BIN_DIR/wifilink"
echo "Installed WiFiLink Desktop to $APP_DIR"
echo "Desktop launcher registered at $DESKTOP_DIR/wifilink.desktop"

echo ""
echo "=== Post-Install Capability Check ==="
echo "Display Session: \${XDG_SESSION_TYPE:-unknown} (DISPLAY=\${DISPLAY:-unset}, WAYLAND_DISPLAY=\${WAYLAND_DISPLAY:-unset})"
for bin in node xdotool ydotool ydotoold wtype ffmpeg scrot grim; do
  if command -v "$bin" >/dev/null 2>&1; then
    echo "  [OK] $bin -> $(command -v "$bin")"
  else
    echo "  [MISSING] $bin"
  fi
done
if [ -e /dev/uinput ]; then
  if [ -w /dev/uinput ]; then
    echo "  [OK] /dev/uinput is writable by $(id -un)"
  else
    echo "  [ACTION NEEDED] /dev/uinput is not writable by $(id -un)."
    echo "    Fix for Wayland ydotool: sudo usermod -aG input \$(id -un) && echo 'KERNEL==\"uinput\", GROUP=\"input\", MODE=\"0660\"' | sudo tee /etc/udev/rules.d/80-uinput.rules"
  fi
fi
if [ "\${#INSTALL_WARNINGS[@]}" -gt 0 ]; then
  for w in "\${INSTALL_WARNINGS[@]}"; do
    echo "  [WARN] $w"
  done
fi

PORT="\${PORT:-3000}"
"$APP_DIR/start-linux.sh" &
sleep 1.5
if command -v curl >/dev/null 2>&1; then
  CAP_JSON="$(curl -fsS "http://127.0.0.1:\${PORT}/api/capabilities?refresh=1" 2>/dev/null || true)"
  if [ -n "$CAP_JSON" ]; then
    echo "Live Capability Probe (/api/capabilities?refresh=1):"
    echo "$CAP_JSON"
  fi
fi
wait || true
exit 0
__WIFILINK_TAR_GZ_BELOW__
`;

  return {
    filename: 'wifilink-linux-installer.sh',
    mimeType: 'application/x-sh',
    content: Buffer.concat([Buffer.from(installerHeader, 'utf8'), Buffer.from(payloadB64, 'utf8')]),
  };
}
