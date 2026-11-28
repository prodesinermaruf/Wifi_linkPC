import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Info,
  Laptop,
  Monitor,
  Terminal,
  Wifi,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import type { DesktopDownloadInfo } from '../types';

type TargetOsTab = 'linux' | 'windows' | 'macos';

interface DesktopDownloadModalProps {
  open: boolean;
  localIpv4: string;
  onClose: () => void;
}

function detectInitialOs(): TargetOsTab {
  if (typeof navigator === 'undefined') return 'linux';
  const ua = navigator.userAgent.toLowerCase();
  if (ua.includes('win')) return 'windows';
  if (ua.includes('mac')) return 'macos';
  return 'linux';
}

export function DesktopDownloadModal({
  open,
  localIpv4,
  onClose,
}: DesktopDownloadModalProps) {
  const [selectedOs, setSelectedOs] = useState<TargetOsTab>(detectInitialOs);
  const [info, setInfo] = useState<DesktopDownloadInfo | null>(null);
  const [copiedCmd, setCopiedCmd] = useState(false);

  useEffect(() => {
    if (!open) return;
    fetch('/api/downloads/info')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data) setInfo(data as DesktopDownloadInfo);
      })
      .catch(() => {});
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const activeIp = info?.localIpv4 || localIpv4 || '127.0.0.1';
  const activePort = info?.port || 3000;
  const hostPort = info?.hostPort || 49152;

  const copyCommand = async (cmd: string) => {
    try {
      await navigator.clipboard.writeText(cmd);
      setCopiedCmd(true);
      window.setTimeout(() => setCopiedCmd(false), 1600);
    } catch {
      // ignore clipboard unavailability
    }
  };

  const linuxInstallCmd = 'chmod +x wifilink-linux-installer.sh && ./wifilink-linux-installer.sh';
  const macCmd = 'tar -xzf wifilink-desktop-linux-macos.tar.gz && cd wifilink-desktop && chmod +x start-macos.command && ./start-macos.command';
  const winCmd = 'Extract wifilink-desktop-windows-all.zip & double-click start-windows.bat';

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl bg-white dark:bg-[#141D2F] border border-slate-200 dark:border-[#22304A] rounded-2xl shadow-2xl overflow-hidden"
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-[#22304A] flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-[#1B2A4A] text-blue-600 dark:text-[#38BDF8] flex items-center justify-center shrink-0">
              <Download className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white truncate">
                Download & Run Desktop App
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                Standalone cross-platform bundles · No npm install required
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#1B253B]"
            aria-label="Close download modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {/* OS Switcher */}
          <div className="grid grid-cols-3 gap-2 p-1 rounded-xl bg-slate-100 dark:bg-[#0B1120] border border-slate-200/80 dark:border-[#22304A]">
            {(
              [
                { id: 'linux', label: 'Linux (All Distros)', icon: Terminal },
                { id: 'windows', label: 'Windows 10 / 11', icon: Monitor },
                { id: 'macos', label: 'macOS', icon: Laptop },
              ] as const
            ).map(({ id, label, icon: Icon }) => {
              const active = selectedOs === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setSelectedOs(id)}
                  className={`flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-medium transition-all whitespace-nowrap ${
                    active
                      ? 'wl-btn-primary'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{label}</span>
                </button>
              );
            })}
          </div>

          {selectedOs === 'linux' && (
            <div className="space-y-4">
              <div className="rounded-xl p-4 bg-slate-50 dark:bg-[#0E1525] border border-slate-200 dark:border-[#22304A] space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                      Universal Linux Installer (.sh)
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                      Works on Ubuntu, Debian, Linux Mint, Pop!_OS, Fedora, Arch, Manjaro, openSUSE, Kali & Alpine (x64 & ARM64). Registers desktop menu icon & CLI command <span className="font-mono text-slate-700 dark:text-slate-300">wifilink</span>.
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2.5">
                  <a
                    href="/api/downloads/linux-installer"
                    download="wifilink-linux-installer.sh"
                    className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-lg wl-btn-primary whitespace-nowrap shrink-0"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download Linux Installer (.sh)
                  </a>
                  <a
                    href="/api/downloads/portable-tar-gz"
                    download="wifilink-desktop-linux-macos.tar.gz"
                    className="inline-flex items-center gap-2 px-3.5 py-2.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-[#22304A] bg-white dark:bg-[#141D2F] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#1B263B] whitespace-nowrap shrink-0"
                  >
                    Portable Archive (.tar.gz)
                  </a>
                  <a
                    href="/api/downloads/linux-launcher"
                    download="wifilink-linux-window.sh"
                    className="inline-flex items-center gap-1.5 px-3 py-2.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-[#22304A] text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#1B263B] whitespace-nowrap shrink-0"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Window Shortcut (.sh)
                  </a>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                  <span>Run in any Linux terminal:</span>
                  <button
                    type="button"
                    onClick={() => copyCommand(linuxInstallCmd)}
                    className="inline-flex items-center gap-1 text-blue-600 dark:text-[#60A5FA] hover:underline"
                  >
                    {copiedCmd ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedCmd ? 'Copied' : 'Copy Command'}
                  </button>
                </div>
                <pre className="p-3 rounded-xl bg-slate-900 dark:bg-[#0B1120] border border-slate-800 dark:border-[#22304A] text-xs font-mono text-emerald-400 overflow-x-auto">
                  {linuxInstallCmd}
                </pre>
              </div>
            </div>
          )}

          {selectedOs === 'windows' && (
            <div className="space-y-4">
              <div className="rounded-xl p-4 bg-slate-50 dark:bg-[#0E1525] border border-slate-200 dark:border-[#22304A] space-y-3">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Windows 10 / 11 Standalone Package (.zip)
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                    Includes pre-compiled desktop runtime, Edge/Chrome app-window launcher (<span className="font-mono text-slate-700 dark:text-slate-300">start-windows.bat</span>), and PowerShell launcher (<span className="font-mono text-slate-700 dark:text-slate-300">start-windows.ps1</span>) for x64 & ARM64 PCs.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2.5">
                  <a
                    href="/api/downloads/windows-zip"
                    download="wifilink-desktop-windows-all.zip"
                    className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-lg wl-btn-primary whitespace-nowrap shrink-0"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download Windows Bundle (.zip)
                  </a>
                  <a
                    href="/api/downloads/windows-launcher"
                    download="wifilink-windows-window.bat"
                    className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-[#22304A] bg-white dark:bg-[#141D2F] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#1B263B] whitespace-nowrap shrink-0"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Quick Window Launcher (.bat)
                  </a>
                </div>
              </div>

              <div className="p-3 rounded-xl bg-slate-900 dark:bg-[#0B1120] border border-slate-800 dark:border-[#22304A] text-xs font-mono text-slate-300">
                {winCmd}
              </div>
            </div>
          )}

          {selectedOs === 'macos' && (
            <div className="space-y-4">
              <div className="rounded-xl p-4 bg-slate-50 dark:bg-[#0E1525] border border-slate-200 dark:border-[#22304A] space-y-3">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    macOS Universal Bundle (.tar.gz)
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                    Compatible with Apple Silicon (M1–M4) and Intel Macs. Extract and run <span className="font-mono text-slate-700 dark:text-slate-300">start-macos.command</span>.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2.5">
                  <a
                    href="/api/downloads/portable-tar-gz"
                    download="wifilink-desktop-linux-macos.tar.gz"
                    className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-lg wl-btn-primary whitespace-nowrap shrink-0"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download macOS Bundle (.tar.gz)
                  </a>
                  <a
                    href="/api/downloads/macos-launcher"
                    download="wifilink-macos-window.command"
                    className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-[#22304A] bg-white dark:bg-[#141D2F] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#1B263B] whitespace-nowrap shrink-0"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Quick Window (.command)
                  </a>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                  <span>Run in Terminal:</span>
                  <button
                    type="button"
                    onClick={() => copyCommand(macCmd)}
                    className="inline-flex items-center gap-1 text-blue-600 dark:text-[#60A5FA] hover:underline"
                  >
                    {copiedCmd ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedCmd ? 'Copied' : 'Copy Command'}
                  </button>
                </div>
                <pre className="p-3 rounded-xl bg-slate-900 dark:bg-[#0B1120] border border-slate-800 dark:border-[#22304A] text-xs font-mono text-emerald-400 overflow-x-auto">
                  {macCmd}
                </pre>
              </div>
            </div>
          )}

          {/* LAN / Hotspot / Anytime Mobile Link Summary */}
          <div className="flex items-start gap-3 pt-2 border-t border-slate-200 dark:border-[#22304A] text-xs text-slate-500 dark:text-slate-400">
            <Info className="w-4 h-4 text-blue-600 dark:text-[#38BDF8] shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p>
                Requires <span className="font-semibold text-slate-700 dark:text-slate-200">Node.js 18+</span> (auto-installed on Linux). Once running, same Wi-Fi, Mobile Hotspot, and Ethernet LAN peers auto-connect on{' '}
                <span className="font-mono text-slate-700 dark:text-slate-200">
                  {activeIp}:{activePort}
                </span>{' '}
                (TLS{' '}
                <span className="font-mono text-emerald-600 dark:text-emerald-400">
                  {hostPort}
                </span>
                ).
              </p>
              <p className="flex items-center gap-1.5 text-[11px] text-slate-400">
                <Wifi className="w-3 h-3 text-emerald-500 shrink-0" />
                Auto-discovery active on NSD _wifilink._tcp, UDP 47899 &amp; TLS {hostPort}.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
