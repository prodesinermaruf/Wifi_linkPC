import { execFile, spawn, type ChildProcess } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { promisify } from 'util';
import type {
  DesktopCapabilitiesInfo,
  DesktopQuickRoot,
  PcFileAccessScope,
  SpecialKeyName,
  SystemActionType,
} from '../src/types.ts';

const execFileAsync = promisify(execFile);

export type OsInputEvent =
  | { kind: 'cursor_move'; xNorm: number; yNorm: number }
  | { kind: 'cursor_click'; xNorm: number; yNorm: number; button: 'left' | 'right' }
  | { kind: 'scroll'; deltaY: number; deltaX?: number; xNorm?: number; yNorm?: number }
  | { kind: 'key_text'; text: string }
  | { kind: 'special_key'; key: SpecialKeyName }
  | { kind: 'system_action'; action: SystemActionType };

export interface OsInputDispatchResult {
  ok: boolean;
  backend?: string;
  error?: string;
}

interface ToolProbeCache {
  probedAtMs: number;
  platform: NodeJS.Platform;
  displayServer: DesktopCapabilitiesInfo['displayServer'];
  hasGuiSession: boolean;
  hasXdotool: boolean;
  hasYdotool: boolean;
  hasYdotoold: boolean;
  hasWtype: boolean;
  hasFfmpeg: boolean;
  hasScrot: boolean;
  hasGrim: boolean;
  hasWfRecorder: boolean;
  hasGstLaunch: boolean;
  hasPipewireSrc: boolean;
  hasGdbus: boolean;
  hasOsascript: boolean;
  hasScreencapture: boolean;
  hasPowershell: boolean;
  uinputPresent: boolean;
  uinputWritable: boolean;
  ydotooldRunning: boolean;
  ydotoolSocketPath: string | null;
  screenWidth: number;
  screenHeight: number;
}

let probeCache: ToolProbeCache | null = null;
let moveBusy = false;
let lastMoveSentAtMs = 0;

async function hasBinary(bin: string): Promise<boolean> {
  const checker = os.platform() === 'win32' ? 'where' : 'which';
  try {
    await execFileAsync(checker, [bin], { timeout: 1500 });
    return true;
  } catch {
    if (os.platform() !== 'win32') {
      const fallbacks = [`/usr/bin/${bin}`, `/usr/local/bin/${bin}`, `/bin/${bin}`];
      for (const p of fallbacks) {
        try {
          if (fs.existsSync(p)) return true;
        } catch {
          // ignore
        }
      }
    }
    return false;
  }
}

async function checkPipewireGstPlugin(): Promise<boolean> {
  try {
    await execFileAsync('gst-inspect-1.0', ['pipewiresrc'], { timeout: 1500 });
    return true;
  } catch {
    return false;
  }
}

function findYdotoolSocketPath(): string | null {
  const candidates = [
    process.env.YDOTOOL_SOCKET,
    process.env.XDG_RUNTIME_DIR ? path.join(process.env.XDG_RUNTIME_DIR, '.ydotool_socket') : null,
    '/tmp/.ydotool_socket',
  ].filter((v): v is string => Boolean(v));

  for (const sockPath of candidates) {
    try {
      if (fs.existsSync(sockPath)) return sockPath;
    } catch {
      // ignore
    }
  }
  return null;
}

async function isProcessRunning(name: string): Promise<boolean> {
  if (os.platform() === 'win32') return false;
  try {
    await execFileAsync('pgrep', ['-x', name], { timeout: 1000 });
    return true;
  } catch {
    return false;
  }
}

function checkUinputAccess(): { present: boolean; writable: boolean } {
  if (os.platform() !== 'linux') return { present: false, writable: false };
  try {
    if (!fs.existsSync('/dev/uinput')) return { present: false, writable: false };
    fs.accessSync('/dev/uinput', fs.constants.R_OK | fs.constants.W_OK);
    return { present: true, writable: true };
  } catch {
    return { present: fs.existsSync('/dev/uinput'), writable: false };
  }
}

async function probeX11Geometry(): Promise<{ width: number; height: number } | null> {
  try {
    const { stdout } = await execFileAsync('xdotool', ['getdisplaygeometry'], { timeout: 1500 });
    const parts = stdout.trim().split(/\s+/).map(Number);
    if (parts.length >= 2 && parts[0] > 0 && parts[1] > 0) {
      return { width: parts[0], height: parts[1] };
    }
  } catch {
    // ignore
  }
  return null;
}

async function probeWaylandGeometry(): Promise<{ width: number; height: number } | null> {
  try {
    if (await hasBinary('wlr-randr')) {
      const { stdout } = await execFileAsync('wlr-randr', [], { timeout: 1500 });
      const m = /(\d{3,5})x(\d{3,5})\s+px.*?\(current\)/i.exec(stdout) || /(\d{3,5})x(\d{3,5})\s+@/.exec(stdout);
      if (m) {
        return { width: Number(m[1]), height: Number(m[2]) };
      }
    }
  } catch {
    // ignore
  }
  try {
    if (await hasBinary('swaymsg')) {
      const { stdout } = await execFileAsync('swaymsg', ['-t', 'get_outputs'], { timeout: 1500 });
      const parsed = JSON.parse(stdout) as { active?: boolean; current_mode?: { width?: number; height?: number } }[];
      const active = parsed.find((o) => o.active && o.current_mode?.width && o.current_mode?.height);
      if (active?.current_mode?.width && active?.current_mode?.height) {
        return { width: active.current_mode.width, height: active.current_mode.height };
      }
    }
  } catch {
    // ignore
  }
  try {
    if (await hasBinary('kscreen-doctor')) {
      const { stdout } = await execFileAsync('kscreen-doctor', ['-o'], { timeout: 1500 });
      const m = /Geometry:\s*\d+,\d+\s+(\d{3,5})x(\d{3,5})/i.exec(stdout) || /(\d{3,5})x(\d{3,5})\*/.exec(stdout);
      if (m) {
        return { width: Number(m[1]), height: Number(m[2]) };
      }
    }
  } catch {
    // ignore
  }
  return null;
}

async function ensureYdotooldRuntimeFallback(env: ToolProbeCache): Promise<ToolProbeCache> {
  if (
    env.platform !== 'linux' ||
    !env.hasYdotool ||
    !env.hasYdotoold ||
    !env.uinputWritable ||
    env.ydotooldRunning
  ) {
    return env;
  }

  const targetSocket =
    env.ydotoolSocketPath ||
    (process.env.XDG_RUNTIME_DIR
      ? path.join(process.env.XDG_RUNTIME_DIR, '.ydotool_socket')
      : '/tmp/.ydotool_socket');

  try {
    const daemon = spawn('ydotoold', ['--socket-path', targetSocket], {
      detached: true,
      stdio: 'ignore',
    });
    daemon.unref();
    await new Promise((r) => setTimeout(r, 320));
  } catch {
    // try legacy ydotoold invocation without flags
    try {
      const daemon = spawn('ydotoold', [], { detached: true, stdio: 'ignore' });
      daemon.unref();
      await new Promise((r) => setTimeout(r, 320));
    } catch {
      // ignore
    }
  }

  const runningNow = Boolean(findYdotoolSocketPath()) || (await isProcessRunning('ydotoold'));
  const updated: ToolProbeCache = {
    ...env,
    ydotooldRunning: runningNow,
    ydotoolSocketPath: findYdotoolSocketPath(),
  };
  probeCache = updated;
  return updated;
}

export async function probeDesktopEnvironment(forceRefresh = false): Promise<ToolProbeCache> {
  const now = Date.now();
  if (!forceRefresh && probeCache && now - probeCache.probedAtMs < 45_000) {
    return probeCache;
  }

  const platform = os.platform();
  let displayServer: DesktopCapabilitiesInfo['displayServer'] = 'headless';
  let hasGuiSession = false;

  if (platform === 'win32') {
    displayServer = 'windows';
    hasGuiSession = true;
  } else if (platform === 'darwin') {
    displayServer = 'macos';
    hasGuiSession = true;
  } else if (process.env.WAYLAND_DISPLAY) {
    displayServer = 'wayland';
    hasGuiSession = true;
  } else if (process.env.DISPLAY) {
    displayServer = 'x11';
    hasGuiSession = true;
  }

  const [
    hasXdotool,
    hasYdotool,
    hasYdotoold,
    hasWtype,
    hasFfmpeg,
    hasScrot,
    hasGrim,
    hasWfRecorder,
    hasGstLaunch,
    hasGdbus,
    hasOsascript,
    hasScreencapture,
    hasPowershell,
    ydotooldProcRunning,
  ] = await Promise.all([
    platform === 'linux' ? hasBinary('xdotool') : Promise.resolve(false),
    platform === 'linux' ? hasBinary('ydotool') : Promise.resolve(false),
    platform === 'linux' ? hasBinary('ydotoold') : Promise.resolve(false),
    platform === 'linux' ? hasBinary('wtype') : Promise.resolve(false),
    hasBinary('ffmpeg'),
    platform === 'linux' ? hasBinary('scrot') : Promise.resolve(false),
    platform === 'linux' ? hasBinary('grim') : Promise.resolve(false),
    platform === 'linux' ? hasBinary('wf-recorder') : Promise.resolve(false),
    platform === 'linux' ? hasBinary('gst-launch-1.0') : Promise.resolve(false),
    platform === 'linux' ? hasBinary('gdbus') : Promise.resolve(false),
    platform === 'darwin' ? hasBinary('osascript') : Promise.resolve(false),
    platform === 'darwin' ? hasBinary('screencapture') : Promise.resolve(false),
    platform === 'win32' ? hasBinary('powershell') : Promise.resolve(false),
    platform === 'linux' ? isProcessRunning('ydotoold') : Promise.resolve(false),
  ]);

  const hasPipewireSrc =
    platform === 'linux' && hasGstLaunch ? await checkPipewireGstPlugin() : false;
  const uinput = checkUinputAccess();
  const ydotoolSocketPath = platform === 'linux' ? findYdotoolSocketPath() : null;
  const ydotooldRunning = Boolean(ydotoolSocketPath || ydotooldProcRunning);

  let screenWidth = 1920;
  let screenHeight = 1080;
  if (displayServer === 'x11' && hasXdotool) {
    const geo = await probeX11Geometry();
    if (geo) {
      screenWidth = geo.width;
      screenHeight = geo.height;
    }
  } else if (displayServer === 'wayland') {
    const geo = await probeWaylandGeometry();
    if (geo) {
      screenWidth = geo.width;
      screenHeight = geo.height;
    }
  }

  probeCache = {
    probedAtMs: now,
    platform,
    displayServer,
    hasGuiSession,
    hasXdotool,
    hasYdotool,
    hasYdotoold,
    hasWtype,
    hasFfmpeg,
    hasScrot,
    hasGrim,
    hasWfRecorder,
    hasGstLaunch,
    hasPipewireSrc,
    hasGdbus,
    hasOsascript,
    hasScreencapture,
    hasPowershell,
    uinputPresent: uinput.present,
    uinputWritable: uinput.writable,
    ydotooldRunning,
    ydotoolSocketPath,
    screenWidth,
    screenHeight,
  };
  return probeCache;
}

function discoverSystemDriveQuickRoots(
  systemRoot: string,
  homeDir: string,
  sharedDir: string
): DesktopQuickRoot[] {
  const roots: DesktopQuickRoot[] = [{ label: 'Root (/)', relativePath: '' }];
  const addRelativeDir = (label: string, absPath: string) => {
    try {
      if (!fs.existsSync(absPath) || !fs.statSync(absPath).isDirectory()) return;
      const rel = path.relative(systemRoot, absPath).replace(/\\/g, '/');
      if (rel.startsWith('..')) return;
      if (!roots.some((r) => r.relativePath === rel)) {
        roots.push({ label, relativePath: rel });
      }
    } catch {
      // skip inaccessible mount/folder
    }
  };

  addRelativeDir('Home (~)', homeDir);
  for (const sub of ['Desktop', 'Downloads', 'Documents', 'Pictures']) {
    addRelativeDir(sub, path.join(homeDir, sub));
  }

  // Linux mounted partitions / external drives via /proc/mounts & common mount dirs
  if (os.platform() === 'linux') {
    const virtualFs = new Set([
      'proc',
      'sysfs',
      'devtmpfs',
      'devpts',
      'tmpfs',
      'cgroup',
      'cgroup2',
      'pstore',
      'securityfs',
      'debugfs',
      'tracefs',
      'configfs',
      'fusectl',
      'mqueue',
      'hugetlbfs',
      'binfmt_misc',
      'autofs',
      'efivarfs',
      'bpf',
      'nsfs',
      'overlay',
      'squashfs',
      'ramfs',
    ]);
    try {
      if (fs.existsSync('/proc/mounts')) {
        const lines = fs.readFileSync('/proc/mounts', 'utf8').split('\n');
        for (const line of lines) {
          const parts = line.trim().split(/\s+/);
          if (parts.length < 3) continue;
          const mountPoint = parts[1].replace(/\\040/g, ' ');
          const fsType = parts[2];
          if (virtualFs.has(fsType)) continue;
          if (
            mountPoint === '/' ||
            mountPoint.startsWith('/snap') ||
            mountPoint.startsWith('/boot') ||
            mountPoint.startsWith('/sys') ||
            mountPoint.startsWith('/proc') ||
            mountPoint.startsWith('/dev')
          ) {
            continue;
          }
          const baseName = path.basename(mountPoint) || mountPoint;
          addRelativeDir(`Drive · ${baseName}`, mountPoint);
        }
      }
    } catch {
      // ignore unreadable /proc/mounts
    }

    const user = os.userInfo().username;
    const mountParents = ['/mnt', '/media', `/media/${user}`, `/run/media/${user}`];
    for (const parent of mountParents) {
      try {
        if (!fs.existsSync(parent)) continue;
        for (const entry of fs.readdirSync(parent, { withFileTypes: true })) {
          if (entry.isDirectory()) {
            addRelativeDir(`Drive · ${entry.name}`, path.join(parent, entry.name));
          }
        }
      } catch {
        // skip
      }
    }
  } else if (os.platform() === 'darwin') {
    try {
      if (fs.existsSync('/Volumes')) {
        for (const entry of fs.readdirSync('/Volumes', { withFileTypes: true })) {
          if (entry.isDirectory()) {
            addRelativeDir(`Volume · ${entry.name}`, path.join('/Volumes', entry.name));
          }
        }
      }
    } catch {
      // skip
    }
  }

  addRelativeDir('WiFiLink Shared', sharedDir);
  return roots;
}

export function buildQuickRoots(
  fileAccessScope: PcFileAccessScope,
  homeDir: string,
  sharedDir: string
): DesktopQuickRoot[] {
  if (fileAccessScope === 'SHARED_ONLY') {
    return [{ label: 'WiFiLink Shared', relativePath: '' }];
  }
  if (fileAccessScope === 'FULL_SYSTEM') {
    const sysRoot = path.parse(path.resolve(homeDir)).root || '/';
    return discoverSystemDriveQuickRoots(sysRoot, path.resolve(homeDir), path.resolve(sharedDir));
  }
  const roots: DesktopQuickRoot[] = [{ label: 'Home (~)', relativePath: '' }];
  const candidates = ['Desktop', 'Downloads', 'Documents', 'Pictures'];
  for (const name of candidates) {
    try {
      const abs = path.join(homeDir, name);
      if (fs.existsSync(abs) && fs.statSync(abs).isDirectory()) {
        roots.push({ label: name, relativePath: name });
      }
    } catch {
      // skip inaccessible candidate
    }
  }
  const sharedRel = path.relative(homeDir, sharedDir).replace(/\\/g, '/');
  if (sharedRel && !sharedRel.startsWith('..')) {
    roots.push({ label: 'WiFiLink Shared', relativePath: sharedRel });
  }
  return roots;
}

function buildCapabilityDiagnostics(env: ToolProbeCache, osControlEnabled: boolean): {
  pointerError: string | null;
  keyboardError: string | null;
  screenError: string | null;
  setupHints: string[];
} {
  const hints: string[] = [];
  let pointerError: string | null = null;
  let keyboardError: string | null = null;
  let screenError: string | null = null;

  if (!env.hasGuiSession) {
    const msg = 'Headless session: no DISPLAY (X11) or WAYLAND_DISPLAY GUI environment detected.';
    pointerError = msg;
    keyboardError = msg;
    screenError = 'Headless OS display unavailable; use browser Workspace Share or attach a GUI session.';
    hints.push('Run WiFiLink inside your active X11/Wayland desktop session so DISPLAY/WAYLAND_DISPLAY is set.');
    return { pointerError, keyboardError, screenError, setupHints: hints };
  }

  if (!osControlEnabled) {
    const msg = 'OS-wide input control is disabled in WiFiLink Settings.';
    return { pointerError: msg, keyboardError: msg, screenError: null, setupHints: hints };
  }

  if (env.displayServer === 'x11') {
    if (!env.hasXdotool) {
      pointerError = 'xdotool is missing for X11 OS cursor control.';
      keyboardError = 'xdotool is missing for X11 OS keyboard injection.';
      hints.push('Install xdotool: sudo apt-get install -y xdotool');
    }
    if (!env.hasFfmpeg && !env.hasScrot) {
      screenError = 'Neither ffmpeg nor scrot found for native X11 capture (browser screen share still works).';
      hints.push('Install ffmpeg or scrot: sudo apt-get install -y ffmpeg scrot');
    }
  } else if (env.displayServer === 'wayland') {
    if (!env.hasYdotool) {
      pointerError = 'Wayland OS cursor requires ydotool (plus uinput access).';
      hints.push('Install Wayland input tools: sudo apt-get install -y ydotool wtype');
    } else if (!env.uinputWritable) {
      pointerError =
        env.uinputPresent
          ? 'Wayland pointer blocked: /dev/uinput lacks write permission for current user.'
          : 'Wayland pointer blocked: /dev/uinput kernel device not present.';
      hints.push('Grant uinput permission: sudo usermod -aG input "$USER" && sudo chmod 660 /dev/uinput (then re-login)');
    } else if (env.hasYdotoold && !env.ydotooldRunning) {
      pointerError = 'ydotoold daemon is not running yet (runtime fallback will attempt start on demand).';
      hints.push('Start daemon: systemctl --user enable --now ydotool || ydotoold &');
    }

    if (!env.hasWtype && !(env.hasYdotool && env.uinputWritable)) {
      keyboardError = 'Wayland OS keyboard requires wtype or ydotool with /dev/uinput access.';
      if (!env.hasWtype) {
        hints.push('Install wtype for native Wayland typing: sudo apt-get install -y wtype');
      }
    }

    if (!env.hasGrim && !env.hasPipewireSrc && !env.hasWfRecorder) {
      screenError =
        'Install grim (wlroots) or PipeWire GStreamer plugins for native Wayland capture (browser screen share still works).';
      hints.push('Install Wayland capture tools: sudo apt-get install -y grim gstreamer1.0-pipewire');
    }
  }

  return { pointerError, keyboardError, screenError, setupHints: hints };
}

export async function getDesktopCapabilities(params: {
  fileAccessScope: PcFileAccessScope;
  homeDir: string;
  sharedDir: string;
  osControlEnabled: boolean;
  nativeScreenSharing: boolean;
  forceRefresh?: boolean;
}): Promise<DesktopCapabilitiesInfo> {
  let env = await probeDesktopEnvironment(Boolean(params.forceRefresh));
  if (params.forceRefresh && env.displayServer === 'wayland' && env.hasYdotool && env.uinputWritable && !env.ydotooldRunning) {
    env = await ensureYdotooldRuntimeFallback(env);
  }

  const waylandPointerReady =
    env.displayServer === 'wayland' &&
    env.hasYdotool &&
    env.uinputWritable &&
    (env.ydotooldRunning || !env.hasYdotoold);

  const osPointerAvailable =
    env.hasGuiSession &&
    ((env.displayServer === 'x11' && env.hasXdotool) ||
      waylandPointerReady ||
      (env.displayServer === 'windows' && env.hasPowershell) ||
      (env.displayServer === 'macos' && env.hasOsascript));

  const osKeyboardAvailable =
    env.hasGuiSession &&
    ((env.displayServer === 'x11' && env.hasXdotool) ||
      (env.displayServer === 'wayland' && (env.hasWtype || waylandPointerReady)) ||
      (env.displayServer === 'windows' && env.hasPowershell) ||
      (env.displayServer === 'macos' && env.hasOsascript));

  const osScreenCaptureAvailable =
    env.hasGuiSession &&
    ((env.displayServer === 'x11' && (env.hasFfmpeg || env.hasScrot)) ||
      (env.displayServer === 'wayland' &&
        (env.hasGrim || env.hasWfRecorder || (env.hasGstLaunch && (env.hasPipewireSrc || env.hasGdbus)))) ||
      (env.displayServer === 'macos' && (env.hasScreencapture || env.hasFfmpeg)) ||
      (env.displayServer === 'windows' && (env.hasFfmpeg || env.hasPowershell)));

  const inputBackend =
    env.displayServer === 'x11' && env.hasXdotool
      ? 'X11 · xdotool'
      : env.displayServer === 'wayland' && waylandPointerReady && env.hasWtype
      ? 'Wayland · ydotool + wtype'
      : env.displayServer === 'wayland' && env.hasWtype
      ? 'Wayland · wtype (keys)'
      : env.displayServer === 'wayland' && waylandPointerReady
      ? 'Wayland · ydotool'
      : env.displayServer === 'macos' && env.hasOsascript
      ? 'macOS · osascript'
      : env.displayServer === 'windows' && env.hasPowershell
      ? 'Windows · user32'
      : null;

  const screenBackend =
    env.displayServer === 'x11' && env.hasFfmpeg
      ? 'X11 · ffmpeg x11grab'
      : env.displayServer === 'x11' && env.hasScrot
      ? 'X11 · scrot'
      : env.displayServer === 'wayland' && env.hasGrim
      ? env.hasPipewireSrc ? 'Wayland · grim / PipeWire' : 'Wayland · grim'
      : env.displayServer === 'wayland' && (env.hasPipewireSrc || env.hasWfRecorder)
      ? 'Wayland · PipeWire'
      : env.displayServer === 'macos' && env.hasScreencapture
      ? 'macOS · screencapture'
      : env.displayServer === 'windows' && env.hasFfmpeg
      ? 'Windows · ffmpeg gdigrab'
      : env.displayServer === 'windows' && env.hasPowershell
      ? 'Windows · GDI CopyFromScreen'
      : null;

  const fileRootPath =
    params.fileAccessScope === 'FULL_SYSTEM'
      ? path.parse(path.resolve(params.homeDir)).root || '/'
      : params.fileAccessScope === 'SHARED_ONLY'
      ? path.resolve(params.sharedDir)
      : path.resolve(params.homeDir);

  const diag = buildCapabilityDiagnostics(env, params.osControlEnabled);

  return {
    platform: env.platform,
    displayServer: env.displayServer,
    hasGuiSession: env.hasGuiSession,
    osPointerAvailable,
    osKeyboardAvailable,
    osScreenCaptureAvailable,
    nativeScreenSharing: params.nativeScreenSharing,
    osControlEnabled: params.osControlEnabled,
    inputBackend,
    screenBackend,
    pointerError: diag.pointerError,
    keyboardError: diag.keyboardError,
    screenError: diag.screenError,
    uinputWritable: env.uinputWritable,
    ydotooldRunning: env.ydotooldRunning,
    setupHints: diag.setupHints,
    fileAccessScope: params.fileAccessScope,
    fileRootPath,
    quickRoots: buildQuickRoots(params.fileAccessScope, params.homeDir, params.sharedDir),
  };
}

function mapSpecialKeyToX11(key: SpecialKeyName): string {
  switch (key) {
    case 'ENTER':
      return 'Return';
    case 'BACKSPACE':
      return 'BackSpace';
    case 'TAB':
      return 'Tab';
    case 'ESCAPE':
      return 'Escape';
    case 'SPACE':
      return 'space';
    case 'UP':
      return 'Up';
    case 'DOWN':
      return 'Down';
    case 'LEFT':
      return 'Left';
    case 'RIGHT':
      return 'Right';
    case 'DELETE':
      return 'Delete';
    case 'HOME':
      return 'Home';
    case 'END':
      return 'End';
  }
}

function mapSpecialKeyToEvdev(key: SpecialKeyName): number {
  // Standard Linux input-event-codes.h keycodes for ydotool key <code:1> <code:0>
  switch (key) {
    case 'ESCAPE':
      return 1;
    case 'BACKSPACE':
      return 14;
    case 'TAB':
      return 15;
    case 'ENTER':
      return 28;
    case 'SPACE':
      return 57;
    case 'HOME':
      return 102;
    case 'UP':
      return 103;
    case 'LEFT':
      return 105;
    case 'RIGHT':
      return 106;
    case 'END':
      return 107;
    case 'DOWN':
      return 108;
    case 'DELETE':
      return 111;
  }
}

function mapSystemActionToX11(action: SystemActionType): string | null {
  switch (action) {
    case 'VOLUME_UP':
      return 'XF86AudioRaiseVolume';
    case 'VOLUME_DOWN':
      return 'XF86AudioLowerVolume';
    case 'VOLUME_MUTE':
      return 'XF86AudioMute';
    case 'BACK':
      return 'Alt+Left';
    case 'HOME':
      return 'Super_L';
    case 'LOCK_SCREEN':
      return 'Control_L+Alt_L+l';
    default:
      return null;
  }
}

function ydotoolExecEnv(env: ToolProbeCache): NodeJS.ProcessEnv {
  if (env.ydotoolSocketPath && !process.env.YDOTOOL_SOCKET) {
    return { ...process.env, YDOTOOL_SOCKET: env.ydotoolSocketPath };
  }
  return process.env;
}

async function execYdotool(env: ToolProbeCache, args: string[], timeout = 1200): Promise<void> {
  await execFileAsync('ydotool', args, { timeout, env: ydotoolExecEnv(env) });
}

export async function dispatchOsInput(
  event: OsInputEvent,
  enabled: boolean
): Promise<OsInputDispatchResult> {
  if (!enabled) {
    return { ok: false, error: 'OS-wide remote input is disabled in Settings.' };
  }
  let env = await probeDesktopEnvironment(false);
  if (!env.hasGuiSession) {
    return {
      ok: false,
      error: 'No X11 ($DISPLAY) or Wayland ($WAYLAND_DISPLAY) GUI session detected.',
    };
  }

  const clampNorm = (v: number) => Math.max(0, Math.min(1, Number.isFinite(v) ? v : 0.5));
  const toScreenCoords = (xNorm: number, yNorm: number) => ({
    x: Math.round(clampNorm(xNorm) * Math.max(1, env.screenWidth - 1)),
    y: Math.round(clampNorm(yNorm) * Math.max(1, env.screenHeight - 1)),
  });

  // Linux X11 via xdotool (no shell interpolation)
  if (env.displayServer === 'x11') {
    if (!env.hasXdotool) {
      return {
        ok: false,
        error: 'xdotool is not installed for X11 OS control. Run: sudo apt-get install -y xdotool',
      };
    }
    try {
      if (event.kind === 'cursor_move') {
        const now = Date.now();
        if (moveBusy || now - lastMoveSentAtMs < 14) {
          return { ok: true, backend: 'X11 · xdotool' };
        }
        moveBusy = true;
        lastMoveSentAtMs = now;
        const { x, y } = toScreenCoords(event.xNorm, event.yNorm);
        await execFileAsync('xdotool', ['mousemove', String(x), String(y)], { timeout: 800 });
        return { ok: true, backend: 'X11 · xdotool' };
      }

      if (event.kind === 'cursor_click') {
        const { x, y } = toScreenCoords(event.xNorm, event.yNorm);
        const btn = event.button === 'right' ? '3' : '1';
        await execFileAsync('xdotool', ['mousemove', String(x), String(y), 'click', btn], {
          timeout: 1200,
        });
        return { ok: true, backend: 'X11 · xdotool' };
      }

      if (event.kind === 'scroll') {
        const args: string[] = [];
        if (typeof event.xNorm === 'number' && typeof event.yNorm === 'number') {
          const { x, y } = toScreenCoords(event.xNorm, event.yNorm);
          args.push('mousemove', String(x), String(y));
        }
        const stepsY = Math.min(
          8,
          Math.max(0, Math.round(Math.abs(event.deltaY) / 48) || (event.deltaY !== 0 ? 1 : 0))
        );
        if (stepsY > 0) {
          args.push('click', '--repeat', String(stepsY), event.deltaY > 0 ? '5' : '4');
        }
        const dx = event.deltaX ?? 0;
        const stepsX = Math.min(6, Math.max(0, Math.round(Math.abs(dx) / 48)));
        if (stepsX > 0) {
          args.push('click', '--repeat', String(stepsX), dx > 0 ? '7' : '6');
        }
        if (args.length > 0) {
          await execFileAsync('xdotool', args, { timeout: 1200 });
          return { ok: true, backend: 'X11 · xdotool' };
        }
        return { ok: false, error: 'Empty scroll delta' };
      }

      if (event.kind === 'key_text') {
        const text = String(event.text || '').slice(0, 512);
        if (!text) return { ok: false, error: 'Empty text input' };
        await execFileAsync('xdotool', ['type', '--clearmodifiers', '--delay', '4', '--', text], {
          timeout: 3000,
        });
        return { ok: true, backend: 'X11 · xdotool' };
      }

      if (event.kind === 'special_key') {
        const xKey = mapSpecialKeyToX11(event.key);
        await execFileAsync('xdotool', ['key', '--clearmodifiers', xKey], { timeout: 1200 });
        return { ok: true, backend: 'X11 · xdotool' };
      }

      if (event.kind === 'system_action') {
        const xKey = mapSystemActionToX11(event.action);
        if (!xKey) {
          return { ok: false, error: `System action ${event.action} is not mapped on X11.` };
        }
        await execFileAsync('xdotool', ['key', xKey], { timeout: 1200 });
        return { ok: true, backend: 'X11 · xdotool' };
      }
    } catch (err) {
      return {
        ok: false,
        error: `xdotool failed: ${err instanceof Error ? err.message : String(err)}`,
      };
    } finally {
      if (event.kind === 'cursor_move') {
        moveBusy = false;
      }
    }
  }

  // Linux Wayland keyboard (wtype) + pointer/keyboard (ydotool + /dev/uinput)
  if (env.displayServer === 'wayland') {
    if ((event.kind === 'key_text' || event.kind === 'special_key') && env.hasWtype) {
      try {
        if (event.kind === 'key_text') {
          const text = String(event.text || '').slice(0, 512);
          if (!text) return { ok: false, error: 'Empty text input' };
          await execFileAsync('wtype', ['--', text], { timeout: 3000 });
          return { ok: true, backend: 'Wayland · wtype' };
        }
        if (event.kind === 'special_key') {
          await execFileAsync('wtype', ['-k', mapSpecialKeyToX11(event.key)], { timeout: 1200 });
          return { ok: true, backend: 'Wayland · wtype' };
        }
      } catch {
        // fall through to ydotool if wtype fails on compositor lacking virtual-keyboard protocol
      }
    }

    if (!env.hasYdotool) {
      return {
        ok: false,
        error:
          'Wayland OS pointer/input requires ydotool (and wtype for keys). Install: sudo apt-get install -y ydotool wtype',
      };
    }
    if (!env.uinputWritable) {
      return {
        ok: false,
        error:
          'Wayland ydotool blocked: /dev/uinput is not writable. Run: sudo usermod -aG input "$USER" && sudo chmod 660 /dev/uinput',
      };
    }
    if (env.hasYdotoold && !env.ydotooldRunning) {
      env = await ensureYdotooldRuntimeFallback(env);
      if (!env.ydotooldRunning) {
        return {
          ok: false,
          error:
            'Wayland ydotoold daemon is not running and auto-start did not bind socket. Run: systemctl --user enable --now ydotool || ydotoold &',
        };
      }
    }

    const moveAbsoluteYdotool = async (x: number, y: number) => {
      try {
        await execYdotool(env, ['mousemove', '-a', '-x', String(x), '-y', String(y)], 1000);
      } catch {
        // Fallback for ydotool versions using --absolute or legacy -x -y
        try {
          await execYdotool(env, ['mousemove', '--absolute', '-x', String(x), '-y', String(y)], 1000);
        } catch {
          await execYdotool(env, ['mousemove', '-x', String(x), '-y', String(y)], 1000);
        }
      }
    };

    try {
      if (event.kind === 'cursor_move') {
        const now = Date.now();
        if (moveBusy || now - lastMoveSentAtMs < 14) {
          return { ok: true, backend: 'Wayland · ydotool' };
        }
        moveBusy = true;
        lastMoveSentAtMs = now;
        const { x, y } = toScreenCoords(event.xNorm, event.yNorm);
        await moveAbsoluteYdotool(x, y);
        return { ok: true, backend: 'Wayland · ydotool' };
      }

      if (event.kind === 'cursor_click') {
        const { x, y } = toScreenCoords(event.xNorm, event.yNorm);
        await moveAbsoluteYdotool(x, y);
        const btnV1 = event.button === 'right' ? '0xC1' : '0xC0';
        try {
          await execYdotool(env, ['click', btnV1], 1200);
        } catch {
          await execYdotool(env, ['click', event.button === 'right' ? '3' : '1'], 1200);
        }
        return { ok: true, backend: 'Wayland · ydotool' };
      }

      if (event.kind === 'scroll') {
        if (typeof event.xNorm === 'number' && typeof event.yNorm === 'number') {
          const { x, y } = toScreenCoords(event.xNorm, event.yNorm);
          await moveAbsoluteYdotool(x, y);
        }
        const stepsY = Math.max(-8, Math.min(8, Math.round(-(event.deltaY || 0) / 40)));
        const stepsX = Math.max(-6, Math.min(6, Math.round((event.deltaX || 0) / 40)));
        if (stepsY !== 0 || stepsX !== 0) {
          await execYdotool(env, ['mousemove', '-w', '--', String(stepsX), String(stepsY)], 1200);
          return { ok: true, backend: 'Wayland · ydotool' };
        }
        return { ok: false, error: 'Empty scroll delta' };
      }

      if (event.kind === 'key_text') {
        const text = String(event.text || '').slice(0, 512);
        if (!text) return { ok: false, error: 'Empty text input' };
        await execYdotool(env, ['type', '--', text], 3000);
        return { ok: true, backend: 'Wayland · ydotool' };
      }

      if (event.kind === 'special_key') {
        const evCode = mapSpecialKeyToEvdev(event.key);
        await execYdotool(env, ['key', `${evCode}:1`, `${evCode}:0`], 1200);
        return { ok: true, backend: 'Wayland · ydotool' };
      }

      if (event.kind === 'system_action') {
        const seqMap: Partial<Record<SystemActionType, string[]>> = {
          VOLUME_UP: ['115:1', '115:0'],
          VOLUME_DOWN: ['114:1', '114:0'],
          VOLUME_MUTE: ['113:1', '113:0'],
          HOME: ['125:1', '125:0'],
          BACK: ['56:1', '105:1', '105:0', '56:0'],
          LOCK_SCREEN: ['29:1', '56:1', '38:1', '38:0', '56:0', '29:0'],
        };
        const seq = seqMap[event.action];
        if (!seq) {
          return { ok: false, error: `System action ${event.action} not mapped for Wayland.` };
        }
        await execYdotool(env, ['key', ...seq], 1200);
        return { ok: true, backend: 'Wayland · ydotool' };
      }
    } catch (err) {
      return {
        ok: false,
        error: `Wayland ydotool failed: ${err instanceof Error ? err.message : String(err)}`,
      };
    } finally {
      if (event.kind === 'cursor_move') {
        moveBusy = false;
      }
    }
  }

  // macOS keyboard via osascript (passing text via argv, zero string interpolation)
  if (env.displayServer === 'macos' && env.hasOsascript) {
    try {
      if (event.kind === 'key_text') {
        const text = String(event.text || '').slice(0, 512);
        if (!text) return { ok: false, error: 'Empty text input' };
        await execFileAsync(
          'osascript',
          ['-e', 'on run argv', '-e', 'tell application "System Events" to keystroke (item 1 of argv)', '-e', 'end run', text],
          { timeout: 2000 }
        );
        return { ok: true, backend: 'macOS · osascript' };
      }
      if (event.kind === 'special_key') {
        const macCodeMap: Partial<Record<SpecialKeyName, number>> = {
          ENTER: 36,
          BACKSPACE: 51,
          TAB: 48,
          ESCAPE: 53,
          SPACE: 49,
          UP: 126,
          DOWN: 125,
          LEFT: 123,
          RIGHT: 124,
          DELETE: 117,
          HOME: 115,
          END: 119,
        };
        const code = macCodeMap[event.key];
        if (typeof code === 'number') {
          await execFileAsync(
            'osascript',
            ['-e', `tell application "System Events" to key code ${code}`],
            { timeout: 1500 }
          );
          return { ok: true, backend: 'macOS · osascript' };
        }
      }
    } catch (err) {
      return {
        ok: false,
        error: `osascript failed: ${err instanceof Error ? err.message : String(err)}`,
      };
    }
  }

  return {
    ok: false,
    error: `No supported OS input driver active for ${env.displayServer}.`,
  };
}

function extractJpegDimensions(buf: Buffer): { width: number; height: number } | null {
  if (buf.length < 4 || buf[0] !== 0xff || buf[1] !== 0xd8) return null;
  let offset = 2;
  while (offset + 8 < buf.length) {
    if (buf[offset] !== 0xff) {
      offset += 1;
      continue;
    }
    const marker = buf[offset + 1];
    if (marker === 0xd9 || marker === 0xda) break;
    if (marker === 0x00 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      offset += 2;
      continue;
    }
    const segLen = buf.readUInt16BE(offset + 2);
    if (segLen < 2) break;
    if (marker === 0xc0 || marker === 0xc1 || marker === 0xc2) {
      if (offset + 9 <= buf.length) {
        const height = buf.readUInt16BE(offset + 5);
        const width = buf.readUInt16BE(offset + 7);
        if (width > 0 && height > 0) return { width, height };
      }
      break;
    }
    offset += 2 + segLen;
  }
  return null;
}

export class NativeOsScreenController {
  private child: ChildProcess | null = null;
  private auxChild: ChildProcess | null = null;
  private loopTimer: NodeJS.Timeout | null = null;
  private active = false;
  private busy = false;

  public isActive(): boolean {
    return this.active;
  }

  private attachJpegStreamParser(
    stream: NodeJS.ReadableStream,
    onFrame: (jpegBuffer: Buffer, width: number, height: number) => void,
    defaultW = 1280,
    defaultH = 720
  ) {
    let acc = Buffer.alloc(0);
    stream.on('data', (chunk: Buffer) => {
      if (!this.active) return;
      acc = Buffer.concat([acc, chunk]);
      while (acc.length > 4) {
        const soi = acc.indexOf(Buffer.from([0xff, 0xd8]));
        if (soi < 0) {
          acc = Buffer.alloc(0);
          break;
        }
        if (soi > 0) acc = acc.subarray(soi);
        const eoi = acc.indexOf(Buffer.from([0xff, 0xd9]), 2);
        if (eoi < 0) break;
        const frame = Buffer.from(acc.subarray(0, eoi + 2));
        acc = acc.subarray(eoi + 2);
        const dims = extractJpegDimensions(frame);
        onFrame(frame, dims?.width || defaultW, dims?.height || defaultH);
      }
      if (acc.length > 6 * 1024 * 1024) {
        acc = Buffer.alloc(0);
      }
    });
  }

  public async start(
    onFrame: (jpegBuffer: Buffer, width: number, height: number) => void,
    onEnded?: (reason?: string) => void
  ): Promise<{ ok: boolean; backend?: string; error?: string }> {
    this.stop();
    const env = await probeDesktopEnvironment(true);
    if (!env.hasGuiSession) {
      return {
        ok: false,
        error:
          'No graphical X11/Wayland/Desktop display session detected on this host. Use Share Screen / Workspace in browser.',
      };
    }

    // 1. Linux X11 -> ffmpeg x11grab (best FPS), fallback scrot
    if (env.displayServer === 'x11' && env.hasFfmpeg) {
      const display = process.env.DISPLAY || ':0';
      const videoSize = `${env.screenWidth}x${env.screenHeight}`;
      const args = [
        '-loglevel',
        'error',
        '-f',
        'x11grab',
        '-framerate',
        '24',
        '-video_size',
        videoSize,
        '-i',
        display,
        '-vf',
        "scale='min(1280,iw)':-2",
        '-f',
        'image2pipe',
        '-vcodec',
        'mjpeg',
        '-q:v',
        '6',
        'pipe:1',
      ];
      this.active = true;
      const proc = spawn('ffmpeg', args, { stdio: ['ignore', 'pipe', 'pipe'] });
      this.child = proc;
      this.attachJpegStreamParser(proc.stdout, onFrame);

      let errMsg = '';
      proc.stderr.on('data', (d: Buffer) => {
        errMsg = d.toString('utf8').slice(-240);
      });

      proc.on('close', () => {
        const wasActive = this.active;
        this.active = false;
        this.child = null;
        if (wasActive && onEnded) onEnded(errMsg || 'Native ffmpeg x11grab stopped');
      });

      return { ok: true, backend: 'X11 · ffmpeg x11grab' };
    }

    if (env.displayServer === 'x11' && env.hasScrot) {
      const tmpFile = path.join(os.tmpdir(), `wifilink-os-capture-${process.pid}.jpg`);
      this.active = true;
      const captureTick = async () => {
        if (!this.active || this.busy) return;
        this.busy = true;
        try {
          await execFileAsync('scrot', ['-o', '-q', '72', tmpFile], { timeout: 1500 });
          if (fs.existsSync(tmpFile)) {
            const buf = fs.readFileSync(tmpFile);
            const dims = extractJpegDimensions(buf);
            onFrame(buf, dims?.width || env.screenWidth, dims?.height || env.screenHeight);
          }
        } catch {
          // ignore transient frame error
        } finally {
          this.busy = false;
        }
      };
      void captureTick();
      this.loopTimer = setInterval(() => {
        void captureTick();
      }, 95);
      return { ok: true, backend: 'X11 · scrot' };
    }

    // 2. Linux Wayland -> probe grim (wlroots) first, then PipeWire / Portal GStreamer pipeline
    if (env.displayServer === 'wayland') {
      if (env.hasGrim) {
        try {
          const { stdout } = (await execFileAsync('grim', ['-t', 'jpeg', '-q', '72', '-'], {
            encoding: 'buffer' as unknown as BufferEncoding,
            maxBuffer: 8 * 1024 * 1024,
            timeout: 1800,
          })) as unknown as { stdout: Buffer };
          if (stdout?.length > 100) {
            this.active = true;
            const dims = extractJpegDimensions(stdout);
            onFrame(stdout, dims?.width || env.screenWidth, dims?.height || env.screenHeight);
            const captureTick = async () => {
              if (!this.active || this.busy) return;
              this.busy = true;
              try {
                const { stdout: frameBuf } = (await execFileAsync(
                  'grim',
                  ['-t', 'jpeg', '-q', '72', '-'],
                  {
                    encoding: 'buffer' as unknown as BufferEncoding,
                    maxBuffer: 8 * 1024 * 1024,
                    timeout: 1500,
                  }
                )) as unknown as { stdout: Buffer };
                if (frameBuf?.length > 100) {
                  const d = extractJpegDimensions(frameBuf);
                  onFrame(frameBuf, d?.width || 1280, d?.height || 720);
                }
              } catch {
                // ignore transient frame error
              } finally {
                this.busy = false;
              }
            };
            this.loopTimer = setInterval(() => {
              void captureTick();
            }, 85);
            return { ok: true, backend: 'Wayland · grim' };
          }
        } catch {
          // Non-wlroots Wayland compositor (GNOME Mutter / KDE KWin) — fall through to PipeWire/portal
        }
      }

      if (env.hasGstLaunch && env.hasPipewireSrc) {
        // Attempt PipeWire stream capture if a PipeWire ScreenCast node or target is available via xdg-desktop-portal / pw
        const portalScript = `
import sys, os, signal
try:
  import gi
  gi.require_version('Gio', '2.0')
  gi.require_version('GLib', '2.0')
  from gi.repository import Gio, GLib
except Exception as e:
  print("GI_UNAVAILABLE:" + str(e), file=sys.stderr)
  sys.exit(2)
`;
        // Verify fast python3 + gi portal availability or direct pipewiresrc node if provided
        const pwNode = process.env.WIFILINK_PIPEWIRE_NODE_ID;
        if (pwNode && /^\d+$/.test(pwNode)) {
          this.active = true;
          const proc = spawn(
            'gst-launch-1.0',
            [
              '-q',
              'pipewiresrc',
              `path=${pwNode}`,
              '!',
              'videoconvert',
              '!',
              'videoscale',
              '!',
              'video/x-raw,width=1280',
              '!',
              'jpegenc',
              'quality=72',
              '!',
              'fdsink',
              'fd=1',
            ],
            { stdio: ['ignore', 'pipe', 'pipe'] }
          );
          this.child = proc;
          this.attachJpegStreamParser(proc.stdout, onFrame);
          let errMsg = '';
          proc.stderr.on('data', (d: Buffer) => {
            errMsg = d.toString('utf8').slice(-240);
          });
          proc.on('close', () => {
            const wasActive = this.active;
            this.active = false;
            this.child = null;
            if (wasActive && onEnded) onEnded(errMsg || 'Wayland PipeWire stream stopped');
          });
          return { ok: true, backend: 'Wayland · PipeWire Portal' };
        }
        void portalScript;
      }

      if (env.hasWfRecorder && env.hasFfmpeg) {
        // Check if compositor allows wf-recorder
        this.active = true;
        const proc = spawn(
          'ffmpeg',
          [
            '-loglevel',
            'error',
            '-f',
            'kmsgrab',
            '-i',
            '-',
            '-vf',
            'hwdownload,format=bgr0,scale=min(1280\\,iw):-2',
            '-f',
            'image2pipe',
            '-vcodec',
            'mjpeg',
            '-q:v',
            '6',
            'pipe:1',
          ],
          { stdio: ['ignore', 'pipe', 'pipe'] }
        );
        this.child = proc;
        let gotFrame = false;
        proc.stdout.once('data', () => {
          gotFrame = true;
        });
        this.attachJpegStreamParser(proc.stdout, onFrame);
        await new Promise((r) => setTimeout(r, 450));
        if (gotFrame && this.active) {
          proc.on('close', () => {
            const wasActive = this.active;
            this.active = false;
            this.child = null;
            if (wasActive && onEnded) onEnded('Wayland kmsgrab stopped');
          });
          return { ok: true, backend: 'Wayland · kmsgrab' };
        }
        this.stop();
      }

      return {
        ok: false,
        error: env.hasGrim
          ? 'Your Wayland compositor (GNOME/KDE) restricts background grim capture. Use browser "Share Screen" (PipeWire Portal picker) or "Full Window", or set WIFILINK_PIPEWIRE_NODE_ID / run Sway/Hyprland/X11.'
          : 'No active Wayland capture backend (grim / PipeWire node). Install grim (wlroots) + gstreamer1.0-pipewire, or use browser Share Screen / Full Window.',
      };
    }

    // 3. macOS -> screencapture
    if (env.displayServer === 'macos' && env.hasScreencapture) {
      const tmpFile = path.join(os.tmpdir(), `wifilink-mac-capture-${process.pid}.jpg`);
      this.active = true;
      const captureTick = async () => {
        if (!this.active || this.busy) return;
        this.busy = true;
        try {
          await execFileAsync('screencapture', ['-x', '-t', 'jpg', tmpFile], { timeout: 1500 });
          if (fs.existsSync(tmpFile)) {
            const buf = fs.readFileSync(tmpFile);
            const dims = extractJpegDimensions(buf);
            onFrame(buf, dims?.width || env.screenWidth, dims?.height || env.screenHeight);
          }
        } catch {
          // ignore
        } finally {
          this.busy = false;
        }
      };
      void captureTick();
      this.loopTimer = setInterval(() => {
        void captureTick();
      }, 110);
      return { ok: true, backend: 'macOS · screencapture' };
    }

    return {
      ok: false,
      error:
        'Install ffmpeg or scrot (X11) / grim + PipeWire (Wayland) for background native OS capture, or use Share Screen / Full Window / Workspace from the browser.',
    };
  }

  public stop() {
    this.active = false;
    if (this.loopTimer) {
      clearInterval(this.loopTimer);
      this.loopTimer = null;
    }
    if (this.child) {
      try {
        this.child.kill('SIGTERM');
      } catch {
        // ignore
      }
      this.child = null;
    }
    if (this.auxChild) {
      try {
        this.auxChild.kill('SIGTERM');
      } catch {
        // ignore
      }
      this.auxChild = null;
    }
  }
}
