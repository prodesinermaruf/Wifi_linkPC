import {
  Check,
  Copy,
  ExternalLink,
  Laptop,
  MonitorUp,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Terminal,
  Trash2,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { AnytimeMobileState } from '../types';
import { formatClockTime } from '../utils/format';
import { QrCodeBox } from './QrCodeBox';

interface MobileAnytimeControlViewProps {
  deviceName: string;
  localIpv4: string;
  anytimeMobile: AnytimeMobileState;
  mobileCommandHistory: {
    id: string;
    summary: string;
    fromDevice: string;
    timestampMs: number;
  }[];
  onToggleAnytime: (patch: {
    enabled?: boolean;
    autoApproveTrusted?: boolean;
    autoApproveSameLan?: boolean;
  }) => void;
  onRotatePin: () => void;
  onRevokeToken: (token: string) => void;
  onSendScreenFrame: (dataUrl: string) => void;
  onOpenMobilePreview: () => void;
}

export function MobileAnytimeControlView({
  deviceName,
  localIpv4,
  anytimeMobile,
  mobileCommandHistory,
  onToggleAnytime,
  onRotatePin,
  onRevokeToken,
  onSendScreenFrame,
  onOpenMobilePreview,
}: MobileAnytimeControlViewProps) {
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [sharingScreen, setSharingScreen] = useState(false);
  const [captureError, setCaptureError] = useState<string | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const intervalRef = useRef<number | null>(null);

  const origin = typeof window !== 'undefined' ? window.location.origin : `http://${localIpv4}:3000`;
  const mobilePairUrl = `${origin}/?mobile=1&pin=${encodeURIComponent(anytimeMobile.accessPin)}`;
  const mobileDirectUrl = `${origin}/?mobile=1`;

  const stopScreenCapture = () => {
    if (intervalRef.current) {
      window.clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setSharingScreen(false);
  };

  useEffect(() => {
    if (!anytimeMobile.enabled) {
      stopScreenCapture();
    }
    return () => stopScreenCapture();
  }, [anytimeMobile.enabled]);

  const handleStartScreenShare = async () => {
    setCaptureError(null);
    if (!navigator.mediaDevices?.getDisplayMedia) {
      setCaptureError('Screen sharing is unavailable in this browser context.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: { ideal: 10, max: 15 } },
        audio: false,
      });
      streamRef.current = stream;
      setSharingScreen(true);

      const video = document.createElement('video');
      video.srcObject = stream;
      video.muted = true;
      await video.play();

      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');

      stream.getVideoTracks()[0]?.addEventListener('ended', () => {
        stopScreenCapture();
      });

      intervalRef.current = window.setInterval(() => {
        if (!ctx || video.videoWidth === 0) return;
        const w = Math.min(960, video.videoWidth);
        const h = Math.round((w / video.videoWidth) * video.videoHeight);
        canvas.width = w;
        canvas.height = h;
        ctx.drawImage(video, 0, 0, w, h);
        onSendScreenFrame(canvas.toDataURL('image/jpeg', 0.68));
      }, 220);
    } catch (err) {
      setCaptureError(err instanceof Error ? err.message : 'Screen capture cancelled.');
    }
  };

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(mobilePairUrl);
      setCopiedUrl(true);
      window.setTimeout(() => setCopiedUrl(false), 1800);
    } catch {
      // ignore
    }
  };

  const activeTrustedDevices = anytimeMobile.trustedDevices.filter((d) => !d.revoked);

  return (
    <div className="slide-enter space-y-6">
      {/* Main Split: Pairing QR & Live Stream / Auto-Connect Rules */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <section className="lg:col-span-7 bg-white dark:bg-[#141D2F] border border-slate-200 dark:border-[#22304A] rounded-xl p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100 dark:border-[#22304A]">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Mobile Anytime Desktop Control
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Phones on the same Wi-Fi, Hotspot, or LAN connect automatically or by scanning this QR once.
              </p>
            </div>

            <button
              type="button"
              onClick={() => onToggleAnytime({ enabled: !anytimeMobile.enabled })}
              className={`px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                anytimeMobile.enabled
                  ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                  : 'bg-slate-800 dark:bg-slate-200 text-white dark:text-slate-900'
              }`}
            >
              {anytimeMobile.enabled ? 'Bridge Active · Pause' : 'Enable Mobile Bridge'}
            </button>
          </div>

          {anytimeMobile.enabled ? (
            <div className="flex flex-col sm:flex-row items-start gap-6">
              <QrCodeBox value={mobilePairUrl} size={172} />

              <div className="flex-1 min-w-0 space-y-4">
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Persistent Mobile Access PIN
                  </p>
                  <div className="mt-1 flex items-center gap-3">
                    <span className="font-mono text-3xl font-bold tracking-widest text-slate-900 dark:text-white tabular-nums">
                      {anytimeMobile.accessPin}
                    </span>
                    <button
                      type="button"
                      onClick={onRotatePin}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-[#22304A] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#1B2735] whitespace-nowrap shrink-0"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      Rotate PIN
                    </button>
                  </div>
                </div>

                <div className="space-y-1 text-xs">
                  <p className="text-slate-500 dark:text-slate-400 truncate">
                    Host: <span className="font-medium text-slate-900 dark:text-white">{deviceName}</span> ·{' '}
                    <span className="font-mono tabular-nums">{localIpv4}</span>
                  </p>
                  <p className="text-slate-500 dark:text-slate-400 truncate font-mono">
                    {mobileDirectUrl}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={handleCopyUrl}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 whitespace-nowrap shrink-0"
                  >
                    {copiedUrl ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedUrl ? 'Copied Pair Link' : 'Copy Pair Link'}
                  </button>

                  <a
                    href={mobilePairUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-[#22304A] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#1B2735] whitespace-nowrap shrink-0"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Open Mobile Tab
                  </a>

                  <button
                    type="button"
                    onClick={onOpenMobilePreview}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg wl-btn-primary whitespace-nowrap shrink-0"
                  >
                    <Smartphone className="w-3.5 h-3.5" />
                    Preview Mobile UI
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="py-10 text-center space-y-2">
              <p className="text-sm font-medium text-slate-900 dark:text-white">
                Mobile Bridge is paused
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                Enable the bridge to let trusted phones control this desktop remotely anytime.
              </p>
            </div>
          )}
        </section>

        {/* Right: Screen Stream & Zero-Friction Auto-Connect Controls */}
        <section className="lg:col-span-5 bg-white dark:bg-[#141D2F] border border-slate-200 dark:border-[#22304A] rounded-xl p-6 flex flex-col justify-between gap-5">
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                Auto-Connect & Screen Mirror
              </h3>
              <ShieldCheck className="w-5 h-5 text-blue-600 dark:text-[#38BDF8]" />
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between gap-4 pb-3 border-b border-slate-100 dark:border-[#22304A]">
                <div>
                  <p className="text-xs font-semibold text-slate-900 dark:text-white">
                    Same Wi-Fi / Hotspot / LAN Auto-Pair
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Phones on the same subnet pair seamlessly without typing a PIN.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onToggleAnytime({ autoApproveSameLan: !anytimeMobile.autoApproveSameLan })
                  }
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 ${
                    anytimeMobile.autoApproveSameLan
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-200 dark:bg-[#1B253B] text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {anytimeMobile.autoApproveSameLan ? 'Auto-Pair On' : 'PIN Only'}
                </button>
              </div>

              <div className="flex items-center justify-between gap-4 pb-3 border-b border-slate-100 dark:border-[#22304A]">
                <div>
                  <p className="text-xs font-semibold text-slate-900 dark:text-white">
                    Auto-Reconnect Trusted Phones
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Saved mobile tokens reattach immediately anytime.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onToggleAnytime({ autoApproveTrusted: !anytimeMobile.autoApproveTrusted })
                  }
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 ${
                    anytimeMobile.autoApproveTrusted
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-200 dark:bg-[#1B253B] text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {anytimeMobile.autoApproveTrusted ? 'Enabled' : 'Disabled'}
                </button>
              </div>

              <div className="pt-1 space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-500 dark:text-slate-400">Live Screen Share</span>
                  <span className="font-medium text-slate-900 dark:text-white">
                    {sharingScreen ? 'Streaming to Phone' : 'Off'}
                  </span>
                </div>
                {sharingScreen ? (
                  <button
                    type="button"
                    onClick={stopScreenCapture}
                    className="w-full py-2 px-3 text-xs font-semibold rounded-lg border border-slate-300 dark:border-[#22304A] text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#1B2735]"
                  >
                    Stop Screen Share
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={!anytimeMobile.enabled}
                    onClick={handleStartScreenShare}
                    className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-semibold rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 disabled:opacity-50"
                  >
                    <MonitorUp className="w-3.5 h-3.5" />
                    Share Desktop Screen to Mobile
                  </button>
                )}
                {captureError && (
                  <p className="text-xs text-red-600 dark:text-red-400">{captureError}</p>
                )}
              </div>
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 dark:border-[#22304A] flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Attached Mobile Sessions</span>
            <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
              {anytimeMobile.connectedMobiles.length}
            </span>
          </div>
        </section>
      </div>

      {/* Connected Controllers & Live Command Log */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <section className="lg:col-span-7 bg-white dark:bg-[#141D2F] border border-slate-200 dark:border-[#22304A] rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Paired Mobile Controllers
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Trusted devices reconnect without friction on any session until revoked.
              </p>
            </div>
            <Laptop className="w-4 h-4 text-slate-400" />
          </div>

          {anytimeMobile.connectedMobiles.length > 0 && (
            <div className="space-y-2 pb-3 border-b border-slate-100 dark:border-[#22304A]">
              <p className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
                Active Now · {anytimeMobile.connectedMobiles.length}
              </p>
              {anytimeMobile.connectedMobiles.map((conn) => (
                <div
                  key={conn.sessionId}
                  className="flex items-center justify-between gap-3 py-2 px-3 rounded-lg bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/60"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Smartphone className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                        {conn.deviceName}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                        {conn.platform} · {conn.ip}
                      </p>
                    </div>
                  </div>
                  <span className="text-xs font-mono text-slate-500 tabular-nums shrink-0">
                    {formatClockTime(conn.connectedAtMs)}
                  </span>
                </div>
              ))}
            </div>
          )}

          {activeTrustedDevices.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 py-6 text-center">
              No phones paired yet. Scan the QR code or open the link from your phone on the same Wi-Fi/Hotspot.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-[#22304A]">
              {activeTrustedDevices.map((device) => (
                <div
                  key={device.token}
                  className="py-3 flex items-center justify-between gap-4"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                      {device.deviceName}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 font-mono truncate">
                      {device.platform} · Last active {formatClockTime(device.lastActiveMs)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onRevokeToken(device.token)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-lg border border-red-200 dark:border-red-900/60 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 whitespace-nowrap shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Revoke
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="lg:col-span-5 bg-white dark:bg-[#141D2F] border border-slate-200 dark:border-[#22304A] rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Incoming Mobile Actions
            </h3>
            <Terminal className="w-4 h-4 text-slate-400" />
          </div>

          {mobileCommandHistory.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 py-8 text-center">
              Touchpad taps, view switches, speed tests, and clipboard pushes appear here live.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-[#22304A] max-h-72 overflow-y-auto">
              {mobileCommandHistory.map((item) => (
                <div
                  key={item.id}
                  className="py-2.5 flex items-center justify-between gap-3 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-medium text-slate-900 dark:text-white truncate">
                      {item.summary}
                    </p>
                    <p className="text-slate-500 dark:text-slate-400 truncate">
                      {item.fromDevice}
                    </p>
                  </div>
                  <span className="font-mono text-slate-400 tabular-nums shrink-0">
                    {formatClockTime(item.timestampMs)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
