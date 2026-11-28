import {
  Check,
  Copy,
  MonitorUp,
  Power,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { HostStateSnapshot } from '../hooks/useWiFiLinkApp';
import type { DesktopIdentityInfo, TrustDurationKey } from '../types';
import { formatClockTime } from '../utils/format';
import { QrCodeBox } from './QrCodeBox';

interface HostViewProps {
  identity: DesktopIdentityInfo | null;
  localIpv4: string;
  deviceName: string;
  defaultTrustDuration: TrustDurationKey;
  autoHostOnLan: boolean;
  hostState: HostStateSnapshot;
  onToggleDiscoverable: (discoverable: boolean) => void;
  onToggleAutoHost: (autoHost: boolean) => void;
  onRotatePin: () => void;
  onApprovePairing: (duration: TrustDurationKey) => void;
  onDenyPairing: () => void;
  onSetScreenSharing: (sharing: boolean) => void;
  onEmergencyStop: () => void;
  onSendScreenFrame: (dataUrl: string) => void;
}

export function HostView({
  identity,
  localIpv4,
  deviceName,
  defaultTrustDuration,
  autoHostOnLan,
  hostState,
  onToggleDiscoverable,
  onToggleAutoHost,
  onRotatePin,
  onApprovePairing,
  onDenyPairing,
  onSetScreenSharing,
  onEmergencyStop,
  onSendScreenFrame,
}: HostViewProps) {
  const [copiedUri, setCopiedUri] = useState(false);
  const [selectedTrust, setSelectedTrust] = useState<TrustDurationKey>(defaultTrustDuration);
  const [captureError, setCaptureError] = useState<string | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const intervalRef = useRef<number | null>(null);

  useEffect(() => {
    setSelectedTrust(defaultTrustDuration);
  }, [defaultTrustDuration]);

  const stopLocalCapture = () => {
    if (intervalRef.current) {
      window.clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  };

  useEffect(() => {
    if (!hostState.sharingScreen) {
      stopLocalCapture();
    }
    return () => stopLocalCapture();
  }, [hostState.sharingScreen]);

  const handleStartScreenShare = async () => {
    setCaptureError(null);
    if (!navigator.mediaDevices?.getDisplayMedia) {
      setCaptureError('Screen capture is unavailable in this browser context.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: { ideal: 10, max: 15 } },
        audio: false,
      });
      streamRef.current = stream;
      onSetScreenSharing(true);

      const video = document.createElement('video');
      video.srcObject = stream;
      video.muted = true;
      await video.play();

      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');

      stream.getVideoTracks()[0]?.addEventListener('ended', () => {
        stopLocalCapture();
        onSetScreenSharing(false);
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

  const handleCopyUri = async () => {
    if (!hostState.pairingQrUri) return;
    try {
      await navigator.clipboard.writeText(hostState.pairingQrUri);
      setCopiedUri(true);
      window.setTimeout(() => setCopiedUri(false), 1600);
    } catch {
      // ignore
    }
  };

  return (
    <div className="slide-enter space-y-6">
      {/* Incoming Pairing Request Approval Banner */}
      {hostState.incomingPairing && (
        <section className="bg-amber-50 dark:bg-[#451A03]/40 border border-amber-300 dark:border-amber-700 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-sm font-semibold text-amber-900 dark:text-amber-200">
              Incoming Pairing Request · {hostState.incomingPairing.peerName}
            </h2>
            <p className="text-xs text-amber-800 dark:text-amber-300 font-mono">
              {hostState.incomingPairing.platform} · {hostState.incomingPairing.remoteAddress} · FP:{' '}
              {hostState.incomingPairing.fingerprint.slice(0, 29)}…
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <select
              value={selectedTrust}
              onChange={(e) => setSelectedTrust(e.target.value as TrustDurationKey)}
              className="px-3 py-1.5 text-xs rounded-lg border border-amber-300 dark:border-amber-700 bg-white dark:bg-[#0B1120] text-slate-900 dark:text-white"
            >
              <option value="ONE_HOUR">Trust 1 Hour</option>
              <option value="TWENTY_FOUR_HOURS">Trust 24 Hours</option>
              <option value="SEVEN_DAYS">Trust 7 Days</option>
              <option value="UNTIL_REVOKED">Until Revoked</option>
            </select>
            <button
              type="button"
              onClick={() => onApprovePairing(selectedTrust)}
              className="px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700"
            >
              Approve
            </button>
            <button
              type="button"
              onClick={onDenyPairing}
              className="px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-red-600 text-white hover:bg-red-700"
            >
              Deny
            </button>
          </div>
        </section>
      )}

      {/* Main Host Control Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left: Host Server Controls & Pairing QR */}
        <section className="lg:col-span-7 bg-white dark:bg-[#141D2F] border border-slate-200 dark:border-[#22304A] rounded-xl p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100 dark:border-[#22304A]">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                TLS WireProtocol Host Mode
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Accept encrypted APK & desktop links on TCP{' '}
                <span className="font-mono">{hostState.port || 49152}</span> · UDP Beacon{' '}
                <span className="font-mono">47899</span>.
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => onToggleAutoHost(!autoHostOnLan)}
                className={`px-3 py-2 text-xs font-medium rounded-lg border whitespace-nowrap shrink-0 ${
                  autoHostOnLan
                    ? 'border-blue-500/50 bg-blue-50 dark:bg-[#1B2A4A] text-blue-700 dark:text-[#60A5FA]'
                    : 'border-slate-200 dark:border-[#22304A] text-slate-500'
                }`}
              >
                {autoHostOnLan ? 'Auto-Host LAN' : 'Manual Host'}
              </button>
              <button
                type="button"
                onClick={() => onToggleDiscoverable(!hostState.discoverable)}
                className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                  hostState.discoverable
                    ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                    : 'wl-btn-primary'
                }`}
              >
                <Power className="w-3.5 h-3.5" />
                {hostState.discoverable ? 'Host Active · Stop' : 'Start Host Mode'}
              </button>
            </div>
          </div>

          {hostState.discoverable && hostState.pairingQrUri ? (
            <div className="flex flex-col sm:flex-row items-start gap-6">
              <QrCodeBox value={hostState.pairingQrUri} size={164} />

              <div className="flex-1 min-w-0 space-y-3.5">
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">6-Digit Pairing PIN</p>
                  <div className="mt-1 flex items-center gap-3">
                    <span className="font-mono text-3xl font-bold tracking-widest text-slate-900 dark:text-white tabular-nums">
                      {hostState.pin}
                    </span>
                    <button
                      type="button"
                      onClick={onRotatePin}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-[#22304A] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#1B2735]"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      Rotate PIN
                    </button>
                  </div>
                </div>

                <div className="space-y-1 text-xs">
                  <p className="text-slate-500 dark:text-slate-400">
                    Endpoint: <span className="font-mono text-slate-900 dark:text-white">{localIpv4}:{hostState.port}</span>
                  </p>
                  <p className="text-slate-500 dark:text-slate-400 truncate">
                    Device: <span className="font-medium text-slate-900 dark:text-white">{deviceName}</span>
                  </p>
                  <p className="text-slate-500 dark:text-slate-400 font-mono truncate">
                    FP: {identity?.fingerprint.slice(0, 35)}…
                  </p>
                </div>

                <div className="pt-1 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCopyUri}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900"
                  >
                    {copiedUri ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedUri ? 'Copied QR URI' : 'Copy wifilink://pair URI'}
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="py-10 text-center space-y-2">
              <p className="text-sm font-medium text-slate-900 dark:text-white">
                Host Mode is currently offline
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                Start Host Mode to bind the mutually-authenticated ECDSA P-256 TLS server on port 49152 and generate a scannable pairing QR URI for your Android APK.
              </p>
            </div>
          )}
        </section>

        {/* Right: Screen Sharing & Active Client Telemetry */}
        <section className="lg:col-span-5 bg-white dark:bg-[#141D2F] border border-slate-200 dark:border-[#22304A] rounded-xl p-6 flex flex-col justify-between gap-5">
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                Screen Sharing & Safety
              </h3>
              <ShieldCheck className="w-5 h-5 text-blue-600 dark:text-[#38BDF8]" />
            </div>

            <div className="p-4 rounded-lg bg-slate-50 dark:bg-[#0B1120] border border-slate-200 dark:border-[#22304A] space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-500 dark:text-slate-400">Desktop Capture</span>
                <span className="font-medium text-slate-900 dark:text-white">
                  {hostState.sharingScreen ? 'Streaming Live' : 'Idle'}
                </span>
              </div>

              <div className="flex items-center gap-2">
                {hostState.sharingScreen ? (
                  <button
                    type="button"
                    onClick={() => onSetScreenSharing(false)}
                    className="flex-1 py-2 px-3 text-xs font-semibold rounded-lg border border-slate-300 dark:border-[#22304A] text-slate-800 dark:text-slate-200"
                  >
                    Stop Screen Share
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleStartScreenShare}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-semibold rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900"
                  >
                    <MonitorUp className="w-3.5 h-3.5" />
                    Share Desktop Screen
                  </button>
                )}

                <button
                  type="button"
                  onClick={onEmergencyStop}
                  className="inline-flex items-center gap-1.5 py-2 px-3 text-xs font-semibold rounded-lg bg-red-600 text-white hover:bg-red-700 whitespace-nowrap shrink-0"
                >
                  <ShieldAlert className="w-3.5 h-3.5" />
                  Emergency Stop
                </button>
              </div>

              {captureError && (
                <p className="text-xs text-red-600 dark:text-red-400">{captureError}</p>
              )}
            </div>

            <div className="pt-2 border-t border-slate-100 dark:border-[#22304A] space-y-2">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Connected Controller
              </p>
              {hostState.activeClient ? (
                <div className="flex items-center justify-between gap-3 py-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Smartphone className="w-4 h-4 text-emerald-500 shrink-0" />
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                        {hostState.activeClient.deviceName}
                      </p>
                      <p className="text-xs text-slate-500 font-mono">
                        {hostState.activeClient.platform} · {hostState.activeClient.remoteAddress}
                      </p>
                    </div>
                  </div>
                  <span className="text-xs font-mono text-slate-400 tabular-nums">
                    {formatClockTime(hostState.activeClient.connectedAtMs)}
                  </span>
                </div>
              ) : (
                <p className="text-xs text-slate-400 py-2">
                  No remote controller currently attached.
                </p>
              )}
            </div>
          </div>

          <p className="text-xs text-slate-400 dark:text-slate-500">
            All Host sessions require explicit PIN verification or active trust certificate pinning.
          </p>
        </section>
      </div>
    </div>
  );
}
