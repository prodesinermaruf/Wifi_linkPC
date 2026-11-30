import {
  Cast,
  Check,
  Copy,
  FolderOpen,
  Keyboard,
  Monitor,
  MonitorUp,
  MousePointer,
  Power,
  QrCode,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { HostStateSnapshot } from '../hooks/useWiFiLinkApp';
import type {
  DesktopCapabilitiesInfo,
  DesktopIdentityInfo,
  TrustDurationKey,
} from '../types';
import { formatClockTime } from '../utils/format';
import { PageHeaderBanner, PageStatusBanner } from './PageBannerFooter';
import { QrCodeBox } from './QrCodeBox';

interface HostViewProps {
  identity: DesktopIdentityInfo | null;
  localIpv4: string;
  deviceName: string;
  defaultTrustDuration: TrustDurationKey;
  autoHostOnLan: boolean;
  hostState: HostStateSnapshot;
  capabilities?: DesktopCapabilitiesInfo | null;
  hostStreamStats?: {
    fps: number;
    width: number;
    height: number;
    mode: 'screen' | 'window' | 'workspace' | null;
  };
  captureError?: string | null;
  onToggleDiscoverable: (discoverable: boolean) => void;
  onToggleAutoHost: (autoHost: boolean) => void;
  onRotatePin: () => void;
  onApprovePairing: (duration: TrustDurationKey) => void;
  onDenyPairing: () => void;
  onSetScreenSharing: (sharing: boolean) => void;
  onStartScreenShare?: (mode?: 'screen' | 'window' | 'workspace') => void;
  onStopScreenShare?: () => void;
  onToggleNativeScreenShare?: (sharing: boolean) => void;
  onEmergencyStop: () => void;
  onSendScreenFrame: (dataUrl: string, width?: number, height?: number) => void;
}

export function HostView({
  identity,
  localIpv4,
  deviceName,
  defaultTrustDuration,
  autoHostOnLan,
  hostState,
  capabilities = null,
  hostStreamStats,
  captureError: externalCaptureError = null,
  onToggleDiscoverable,
  onToggleAutoHost,
  onRotatePin,
  onApprovePairing,
  onDenyPairing,
  onSetScreenSharing,
  onStartScreenShare,
  onStopScreenShare,
  onToggleNativeScreenShare,
  onEmergencyStop,
  onSendScreenFrame,
}: HostViewProps) {
  const [copiedUri, setCopiedUri] = useState(false);
  const [selectedTrust, setSelectedTrust] = useState<TrustDurationKey>(defaultTrustDuration);
  const [localCaptureError, setLocalCaptureError] = useState<string | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const intervalRef = useRef<number | null>(null);

  const captureError = externalCaptureError || localCaptureError;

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

  const handleStartScreenShare = async (mode: 'screen' | 'window' | 'workspace' = 'screen') => {
    if (onStartScreenShare) {
      onStartScreenShare(mode);
      return;
    }
    setLocalCaptureError(null);
    if (!navigator.mediaDevices?.getDisplayMedia) {
      setLocalCaptureError('Screen capture is unavailable in this browser context.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: { ideal: 30, max: 60 } },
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
        const w = Math.min(1280, video.videoWidth);
        const h = Math.max(2, Math.round((w / video.videoWidth) * video.videoHeight));
        canvas.width = w;
        canvas.height = h;
        ctx.drawImage(video, 0, 0, w, h);
        onSendScreenFrame(canvas.toDataURL('image/jpeg', 0.72), w, h);
      }, 110);
    } catch (err) {
      setLocalCaptureError(err instanceof Error ? err.message : 'Screen capture cancelled.');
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
    <div className="slide-enter flex-1 h-full min-h-0 flex flex-col gap-3 overflow-hidden">
      <PageHeaderBanner
        icon={Cast}
        title="Host Mode"
        subtitle="Broadcast TLS 49152 listener & UDP 47899 beacons so mobile and desktop controllers can auto-pair"
        connectedPeerName={hostState.activeClient?.deviceName || null}
        connectedPeerPlatform={hostState.activeClient?.platform || null}
        hostDiscoverable={hostState.discoverable}
        onDeviceCardClick={() => onToggleDiscoverable(!hostState.discoverable)}
      />

      {/* Top Action Toolbar */}
      <div className="shrink-0 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onToggleDiscoverable(!hostState.discoverable)}
            className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-xl whitespace-nowrap shrink-0 ${
              hostState.discoverable
                ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                : 'wl-btn-primary'
            }`}
          >
            <Power className="w-3.5 h-3.5" />
            {hostState.discoverable ? 'Host Active · Stop' : 'Start Host Mode'}
          </button>

          <button
            type="button"
            onClick={() => onToggleAutoHost(!autoHostOnLan)}
            className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-xl whitespace-nowrap shrink-0 ${
              autoHostOnLan ? 'wl-btn-contrast' : 'wl-btn-secondary'
            }`}
          >
            {autoHostOnLan ? 'Auto-Host LAN: ON' : 'Auto-Host LAN: OFF'}
          </button>

          {hostState.discoverable && (
            <button
              type="button"
              onClick={onRotatePin}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-xl wl-btn-secondary whitespace-nowrap shrink-0"
            >
              <RefreshCw className="w-3.5 h-3.5 text-slate-400" />
              Rotate PIN
            </button>
          )}

          <button
            type="button"
            onClick={onEmergencyStop}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-xl bg-red-600 text-white hover:bg-red-700 whitespace-nowrap shrink-0"
          >
            <ShieldAlert className="w-3.5 h-3.5" />
            Emergency Stop
          </button>
        </div>

        <span className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
          {localIpv4}:{hostState.port || 49152} · UDP 47899
        </span>
      </div>

      {/* Incoming Pairing Request Approval Banner */}
      {hostState.incomingPairing && (
        <section className="wl-pane border-amber-400 dark:border-amber-600">
          <div className="px-5 py-4 bg-amber-50/70 dark:bg-[#451A03]/30 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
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
                className="px-3 py-1.5 text-xs rounded-lg border border-amber-300 dark:border-amber-700 bg-white dark:bg-[#081224] text-slate-900 dark:text-white"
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
          </div>
        </section>
      )}

      {/* Dual-Pane Host Identity & Screen Sharing Split */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-3 items-stretch overflow-hidden">
        {/* Left Pane: Host Server Identity & Pairing QR */}
        <section className="lg:col-span-7 wl-pane h-full min-h-0">
          <div className="wl-pane-header">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-[#132647] text-blue-600 dark:text-[#38BDF8] flex items-center justify-center shrink-0">
                <QrCode className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                  TLS WireProtocol Host Identity
                </h2>
                <p className="text-xs font-mono text-slate-500 dark:text-slate-400 truncate">
                  TCP {hostState.port || 49152} · ECDSA P-256
                </p>
              </div>
            </div>
            {hostState.discoverable && hostState.pairingQrUri && (
              <button
                type="button"
                onClick={handleCopyUri}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg wl-btn-contrast shrink-0"
              >
                {copiedUri ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedUri ? 'Copied URI' : 'Copy QR URI'}
              </button>
            )}
          </div>

          <div className="p-4 flex-1 min-h-0 overflow-y-auto">
            {hostState.discoverable && hostState.pairingQrUri ? (
              <div className="flex flex-col sm:flex-row items-start gap-6">
                <QrCodeBox value={hostState.pairingQrUri} size={164} />

                <div className="flex-1 min-w-0 space-y-3">
                  <div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">6-Digit Pairing PIN</p>
                    <div className="mt-1 flex items-center gap-3">
                      <span className="font-mono text-3xl font-bold tracking-widest text-slate-900 dark:text-white tabular-nums">
                        {hostState.pin}
                      </span>
                      <button
                        type="button"
                        onClick={onRotatePin}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg wl-btn-secondary"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        Rotate
                      </button>
                    </div>
                  </div>

                  <table className="w-full text-left border-collapse text-xs">
                    <tbody className="divide-y divide-slate-100 dark:divide-[#162742]">
                      <tr>
                        <td className="py-1.5 text-slate-500 dark:text-slate-400">Endpoint</td>
                        <td className="py-1.5 font-mono text-right text-slate-900 dark:text-white tabular-nums">
                          {localIpv4}:{hostState.port}
                        </td>
                      </tr>
                      <tr>
                        <td className="py-1.5 text-slate-500 dark:text-slate-400">Device Name</td>
                        <td className="py-1.5 font-medium text-right text-slate-900 dark:text-white truncate max-w-[180px]">
                          {deviceName}
                        </td>
                      </tr>
                      <tr>
                        <td className="py-1.5 text-slate-500 dark:text-slate-400">Fingerprint</td>
                        <td className="py-1.5 font-mono text-right text-slate-600 dark:text-slate-300 truncate max-w-[180px]">
                          {identity?.fingerprint.slice(0, 26)}…
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            ) : (
              <div className="py-10 text-center space-y-2">
                <p className="text-sm font-medium text-slate-900 dark:text-white">
                  Host Mode is currently offline
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                  Click Start Host Mode above to bind the mutually-authenticated ECDSA P-256 TLS server on port 49152 and generate a scannable pairing QR URI.
                </p>
              </div>
            )}
          </div>

          <div className="wl-pane-footer">
            <span>{hostState.discoverable ? 'Listener Bound' : 'Listener Stopped'}</span>
            <span>X.509 Mutual TLS</span>
          </div>
        </section>

        {/* Right Pane: Screen Sharing & Active Client Telemetry */}
        <section className="lg:col-span-5 wl-pane h-full min-h-0">
          <div className="wl-pane-header">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-[#132647] text-blue-600 dark:text-[#38BDF8] flex items-center justify-center shrink-0">
                <ShieldCheck className="w-4 h-4" />
              </div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                Screen Sharing &amp; Attached Client
              </h3>
            </div>
            <span className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
              {hostState.sharingScreen
                ? hostStreamStats && hostStreamStats.fps > 0
                  ? `${hostStreamStats.fps} fps · ${hostStreamStats.width}×${hostStreamStats.height}`
                  : 'Streaming'
                : 'Idle'}
            </span>
          </div>

          <div className="p-4 flex-1 min-h-0 overflow-y-auto flex flex-col justify-between gap-3">
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                {hostState.sharingScreen ? (
                  <button
                    type="button"
                    onClick={() => {
                      if (hostState.nativeScreenSharing && onToggleNativeScreenShare) {
                        onToggleNativeScreenShare(false);
                      } else if (onStopScreenShare) {
                        onStopScreenShare();
                      } else {
                        onSetScreenSharing(false);
                      }
                    }}
                    className="flex-1 py-2 px-3 text-xs font-semibold rounded-xl wl-btn-secondary"
                  >
                    Stop Screen Share
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => handleStartScreenShare('screen')}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-semibold rounded-xl wl-btn-contrast"
                    >
                      <MonitorUp className="w-3.5 h-3.5" />
                      Share Screen
                    </button>
                    <button
                      type="button"
                      onClick={() => handleStartScreenShare('window')}
                      className="inline-flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-semibold rounded-xl wl-btn-secondary"
                      title="Pick a single full OS window to share at unthrottled 30 FPS"
                    >
                      Full Window
                    </button>
                    <button
                      type="button"
                      onClick={() => handleStartScreenShare('workspace')}
                      className="inline-flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-semibold rounded-xl wl-btn-secondary"
                      title="Share WiFiLink Workspace View even if OS capture is restricted"
                    >
                      Workspace
                    </button>
                    {onToggleNativeScreenShare && (
                      <button
                        type="button"
                        onClick={() => onToggleNativeScreenShare(true)}
                        className="inline-flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-semibold rounded-xl wl-btn-secondary"
                        title={
                          capabilities?.osScreenCaptureAvailable
                            ? `Stream full desktop directly via ${capabilities.screenBackend}`
                            : 'Requires Linux X11/Wayland GUI display with ffmpeg or scrot'
                        }
                      >
                        <Monitor className="w-3.5 h-3.5" />
                        OS Display
                      </button>
                    )}
                  </>
                )}

                <button
                  type="button"
                  onClick={onEmergencyStop}
                  className="inline-flex items-center gap-1.5 py-2 px-3 text-xs font-semibold rounded-xl bg-red-600 text-white hover:bg-red-700 whitespace-nowrap shrink-0"
                >
                  <ShieldAlert className="w-3.5 h-3.5" />
                  Stop All
                </button>
              </div>

              {captureError && (
                <p className="text-xs text-amber-600 dark:text-amber-400 bg-amber-500/10 border border-amber-500/25 rounded-lg px-3 py-2">
                  {captureError}
                </p>
              )}

              {/* PC Remote Access Capabilities Grid */}
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="px-2.5 py-2 rounded-lg bg-slate-50 dark:bg-[#081224] border border-slate-200 dark:border-[#1D3254] flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
                    <FolderOpen className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                    Files
                  </span>
                  <span className="font-mono font-medium text-emerald-600 dark:text-emerald-400 truncate">
                    {capabilities?.fileAccessScope === 'FULL_SYSTEM'
                      ? 'Full System (/)'
                      : capabilities?.fileAccessScope === 'SHARED_ONLY'
                      ? 'Shared'
                      : 'Home (~)'}
                  </span>
                </div>
                <div className="px-2.5 py-2 rounded-lg bg-slate-50 dark:bg-[#081224] border border-slate-200 dark:border-[#1D3254] flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
                    <Monitor className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                    Screen
                  </span>
                  <span className="font-mono font-medium text-slate-900 dark:text-white truncate">
                    {hostState.nativeScreenSharing
                      ? 'Native OS'
                      : capabilities?.osScreenCaptureAvailable
                      ? 'OS + Web'
                      : 'Web/Window'}
                  </span>
                </div>
                <div className="px-2.5 py-2 rounded-lg bg-slate-50 dark:bg-[#081224] border border-slate-200 dark:border-[#1D3254] flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
                    <MousePointer className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                    Pointer
                  </span>
                  <span
                    className={`font-mono font-medium truncate ${
                      capabilities?.osPointerAvailable && capabilities.osControlEnabled
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-amber-600 dark:text-amber-400'
                    }`}
                  >
                    {capabilities?.osPointerAvailable && capabilities.osControlEnabled ? 'OS Cursor' : 'Tab UI'}
                  </span>
                </div>
                <div className="px-2.5 py-2 rounded-lg bg-slate-50 dark:bg-[#081224] border border-slate-200 dark:border-[#1D3254] flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
                    <Keyboard className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                    Keyboard
                  </span>
                  <span
                    className={`font-mono font-medium truncate ${
                      capabilities?.osKeyboardAvailable && capabilities.osControlEnabled
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-amber-600 dark:text-amber-400'
                    }`}
                  >
                    {capabilities?.osKeyboardAvailable && capabilities.osControlEnabled ? 'OS Keys' : 'Tab UI'}
                  </span>
                </div>
              </div>

              {(capabilities?.pointerError || capabilities?.keyboardError || capabilities?.screenError) && (
                <div className="text-[11px] text-amber-700 dark:text-amber-300 bg-amber-500/10 border border-amber-500/25 rounded-lg px-3 py-2 space-y-1">
                  {capabilities.pointerError && <p>Pointer: {capabilities.pointerError}</p>}
                  {capabilities.keyboardError && capabilities.keyboardError !== capabilities.pointerError && (
                    <p>Keyboard: {capabilities.keyboardError}</p>
                  )}
                  {capabilities.screenError && <p>Screen: {capabilities.screenError}</p>}
                </div>
              )}

              <div className="pt-3 border-t border-slate-100 dark:border-[#162742] space-y-2">
                <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  Connected Controller
                </p>
                {hostState.activeClient ? (
                  <div className="flex items-center justify-between gap-3 py-2.5 px-3 rounded-xl bg-slate-50 dark:bg-[#081224] border border-slate-200 dark:border-[#1D3254]">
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
          </div>

          <div className="wl-pane-footer">
            <span>PIN / Cert Pinning Enforced</span>
            <span>Port 49152</span>
          </div>
        </section>
      </div>

      <PageStatusBanner
        headline="Ready to accept incoming Wi-Fi and LAN pairings."
        description="Share your scannable QR URI or 6-digit PIN to pair an Android or desktop controller."
        isConnected={Boolean(hostState.activeClient)}
        isLanReady={hostState.discoverable}
      />
    </div>
  );
}
