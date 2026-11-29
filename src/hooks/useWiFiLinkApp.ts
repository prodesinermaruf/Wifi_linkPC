import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  AnytimeMobileState,
  AppToast,
  AudioRecordingItem,
  AudioSourceMode,
  AuthenticatedUser,
  ConnectionHistoryRecord,
  DesktopIdentityInfo,
  DesktopPreferences,
  DiscoveredPeer,
  FilePreviewData,
  HostClientInfo,
  IncomingPairingRequest,
  InstalledAppSummary,
  LiveSpeedState,
  MobileCommandPayload,
  NetworkDiagnosticsInfo,
  PeerProbeResult,
  ProtocolLogEntry,
  RemoteAudioState,
  RemoteConnectionState,
  RemoteFileEntry,
  RemoteSlotSnapshot,
  ScreenTimePolicy,
  SpeedTestRecord,
  SystemActionType,
  TrustDurationKey,
  TrustedPeerRecord,
} from '../types';

export interface HostStateSnapshot {
  discoverable: boolean;
  port: number | null;
  pin: string;
  pairingQrUri: string | null;
  sharingScreen: boolean;
  streamingAudio: boolean;
  activeClient: HostClientInfo | null;
  incomingPairing: IncomingPairingRequest | null;
}

const DEFAULT_PREFS: DesktopPreferences = {
  deviceName: 'WiFiLink Desktop',
  defaultTrustDuration: 'TWENTY_FOUR_HOURS',
  streamQualityPreset: 'AUTO_ADAPTIVE',
  defaultTouchMode: 'DIRECT_TOUCH',
  autoReconnectTrusted: true,
  autoHostOnLan: true,
  autoApproveSameLan: true,
  themePreference: 'DARK',
};

const DEFAULT_SPEED_STATE: LiveSpeedState = {
  phase: 'IDLE',
  progress: 0,
  pingMs: null,
  jitterMs: null,
  downloadMbps: null,
  uploadMbps: null,
  endpointLabel: 'speed.cloudflare.com',
  errorMessage: null,
  lastMeasuredAtMs: null,
};

export function useWiFiLinkApp() {
  const [loading, setLoading] = useState(true);
  const [identity, setIdentity] = useState<DesktopIdentityInfo | null>(null);
  const [currentUser, setCurrentUser] = useState<AuthenticatedUser | null>(null);
  const [preferences, setPreferences] = useState<DesktopPreferences>(DEFAULT_PREFS);
  const [networkDiagnostics, setNetworkDiagnostics] = useState<NetworkDiagnosticsInfo | null>(null);
  const [networkLoading, setNetworkLoading] = useState(false);
  const [liveSpeedState, setLiveSpeedState] = useState<LiveSpeedState>(DEFAULT_SPEED_STATE);
  const [speedEndpointMode, setSpeedEndpointMode] = useState<'cloudflare' | 'local'>('cloudflare');
  const [speedHistory, setSpeedHistory] = useState<SpeedTestRecord[]>([]);
  const [trustedPeers, setTrustedPeers] = useState<TrustedPeerRecord[]>([]);
  const [connectionHistory, setConnectionHistory] = useState<ConnectionHistoryRecord[]>([]);
  const [discoveredPeers, setDiscoveredPeers] = useState<DiscoveredPeer[]>([]);
  const [screenTimePolicy, setScreenTimePolicy] = useState<ScreenTimePolicy>({
    dailyLimitMinutes: 120,
    downtimeEnabled: false,
    blockedPackages: [],
  });
  const [hostState, setHostState] = useState<HostStateSnapshot>({
    discoverable: false,
    port: null,
    pin: '000000',
    pairingQrUri: null,
    sharingScreen: false,
    streamingAudio: false,
    activeClient: null,
    incomingPairing: null,
  });
  const [remoteState, setRemoteState] = useState<RemoteConnectionState>({ status: 'IDLE' });
  const [remoteSlots, setRemoteSlots] = useState<RemoteConnectionState[]>([
    { status: 'IDLE' },
    { status: 'IDLE' },
    { status: 'IDLE' },
    { status: 'IDLE' },
  ]);
  const [activeRemoteSlot, setActiveRemoteSlot] = useState<number>(0);
  const [localFiles, setLocalFiles] = useState<RemoteFileEntry[]>([]);
  const [localPath, setLocalPath] = useState('');
  const [remoteFiles, setRemoteFiles] = useState<RemoteFileEntry[]>([]);
  const [remotePath, setRemotePath] = useState('');
  const [filePreview, setFilePreview] = useState<FilePreviewData | null>(null);
  const [remoteFilePreview, setRemoteFilePreview] = useState<FilePreviewData | null>(null);
  const [installedApps, setInstalledApps] = useState<InstalledAppSummary[]>([]);
  const [recordings, setRecordings] = useState<AudioRecordingItem[]>([]);
  const [audioState, setAudioState] = useState<RemoteAudioState>({
    enabled: false,
    source: 'DEVICE_PLAYBACK',
    muted: false,
    liveLevel: 0,
    sampleRateHz: 24000,
  });
  const [lanScanning, setLanScanning] = useState(false);
  const [protocolLogs, setProtocolLogs] = useState<ProtocolLogEntry[]>([]);
  const [latestScreenFrame, setLatestScreenFrame] = useState<string | null>(null);
  const [slotScreenFrames, setSlotScreenFrames] = useState<(string | null)[]>([
    null,
    null,
    null,
    null,
  ]);
  const [localIpv4, setLocalIpv4] = useState<string>('127.0.0.1');
  const [anytimeMobile, setAnytimeMobile] = useState<AnytimeMobileState>({
    enabled: true,
    accessPin: '000000',
    autoApproveTrusted: true,
    autoApproveSameLan: true,
    trustedDevices: [],
    connectedMobiles: [],
  });
  const [incomingMobileCommand, setIncomingMobileCommand] = useState<
    (MobileCommandPayload & { fromDevice?: string; timestampMs?: number; seqId: number }) | null
  >(null);
  const [mobileCommandHistory, setMobileCommandHistory] = useState<
    { id: string; summary: string; fromDevice: string; timestampMs: number }[]
  >([]);

  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [appToast, setAppToast] = useState<AppToast | null>(null);

  const speedAbortRef = useRef<AbortController | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const cmdSeqRef = useRef(0);
  const localPathRef = useRef(localPath);
  const audioStateRef = useRef(audioState);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const nextAudioTimeRef = useRef(0);
  const toastTimerRef = useRef<number | null>(null);
  const prevRemoteStatusRef = useRef<RemoteConnectionState['status']>('IDLE');
  const prevSlotStatusesRef = useRef<RemoteConnectionState['status'][]>(['IDLE', 'IDLE', 'IDLE', 'IDLE']);
  const activeSlotRef = useRef<number>(0);
  const prevMobileCountRef = useRef<number>(0);

  localPathRef.current = localPath;
  audioStateRef.current = audioState;
  activeSlotRef.current = activeRemoteSlot;

  const dismissToast = useCallback(() => {
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    setAppToast(null);
  }, []);

  const pushToast = useCallback(
    (kind: AppToast['kind'], title: string, detail?: string) => {
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }
      setAppToast({ id: `${Date.now()}-${Math.random()}`, kind, title, detail });
      toastTimerRef.current = window.setTimeout(() => {
        setAppToast(null);
        toastTimerRef.current = null;
      }, 4200);
    },
    []
  );

  const refreshNetwork = useCallback(async () => {
    setNetworkLoading(true);
    try {
      const res = await fetch('/api/network');
      if (res.ok) {
        const data = (await res.json()) as NetworkDiagnosticsInfo;
        setNetworkDiagnostics(data);
        if (data.localIpv4) setLocalIpv4(data.localIpv4);
      }
    } finally {
      setNetworkLoading(false);
    }
  }, []);

  const refreshLocalFiles = useCallback(async (relPath = '') => {
    const res = await fetch(`/api/files/list?path=${encodeURIComponent(relPath)}`);
    if (res.ok) {
      const data = await res.json();
      setLocalPath(data.relativePath || '');
      setLocalFiles(data.entries || []);
    }
  }, []);

  const bootstrap = useCallback(async () => {
    try {
      const res = await fetch('/api/bootstrap');
      if (res.ok) {
        const data = await res.json();
        setIdentity(data.identity);
        setCurrentUser(data.user);
        setPreferences(data.preferences);
        setSpeedHistory(data.speedHistory || []);
        setTrustedPeers(data.trustedPeers || []);
        setConnectionHistory(data.connectionHistory || []);
        setDiscoveredPeers(data.discoveredPeers || []);
        setScreenTimePolicy(data.screenTimePolicy);
        setHostState(data.hostState);
        setRemoteState(data.controllerState);
        if (Array.isArray(data.controllerSlots)) {
          const idle: RemoteConnectionState = { status: 'IDLE' };
          const normalized: RemoteConnectionState[] = [0, 1, 2, 3].map(
            (i) =>
              (data.controllerSlots as RemoteSlotSnapshot[]).find((s) => s.slotIndex === i)
                ?.state ?? idle
          );
          setRemoteSlots(normalized);
          prevSlotStatusesRef.current = normalized.map((s) => s.status);
        }
        setInstalledApps(data.desktopApps || []);
        setRecordings(data.recordings || []);
        setProtocolLogs(data.protocolLogs || []);
        if (data.localIpv4) setLocalIpv4(data.localIpv4);
        if (data.anytimeMobile) setAnytimeMobile(data.anytimeMobile);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    bootstrap();
    refreshNetwork();
    refreshLocalFiles('');
  }, [bootstrap, refreshNetwork, refreshLocalFiles]);

  // Apply theme preference to <html> (including live OS system changes)
  useEffect(() => {
    const pref = preferences.themePreference;
    const mql = window.matchMedia?.('(prefers-color-scheme: dark)');
    const apply = () => {
      const isDark = pref === 'DARK' || (pref === 'SYSTEM' && Boolean(mql?.matches));
      document.documentElement.classList.toggle('dark', isDark);
    };
    apply();
    if (pref === 'SYSTEM' && mql?.addEventListener) {
      mql.addEventListener('change', apply);
      return () => mql.removeEventListener('change', apply);
    }
  }, [preferences.themePreference]);

  // WebSocket live event stream
  useEffect(() => {
    let closed = false;
    let timer: number | null = null;

    const connectWs = () => {
      if (closed) return;
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${proto}//${window.location.host}/ws`);
      wsRef.current = ws;

      ws.onmessage = (ev) => {
        let msg: { type?: string; payload?: unknown };
        try {
          msg = JSON.parse(ev.data as string);
        } catch {
          return;
        }
        if (!msg.type) return;

        switch (msg.type) {
          case 'host:state':
            setHostState(msg.payload as HostStateSnapshot);
            break;
          case 'remote:state': {
            const nextState = msg.payload as RemoteConnectionState;
            prevRemoteStatusRef.current = nextState.status;
            setRemoteState(nextState);
            break;
          }
          case 'remote:slots_state': {
            const snaps = msg.payload as RemoteSlotSnapshot[];
            if (!Array.isArray(snaps)) break;
            const idle: RemoteConnectionState = { status: 'IDLE' };
            const nextArr: RemoteConnectionState[] = [0, 1, 2, 3].map(
              (i) => snaps.find((s) => s.slotIndex === i)?.state ?? idle
            );
            nextArr.forEach((st, idx) => {
              if (st.status === 'CONNECTED' && prevSlotStatusesRef.current[idx] !== 'CONNECTED') {
                pushToast(
                  'success',
                  `Screen ${idx + 1} Connected · ${st.metrics.peerName}`,
                  `${st.metrics.host}:${st.metrics.port} · ${st.metrics.tlsProtocol}`
                );
              }
            });
            prevSlotStatusesRef.current = nextArr.map((s) => s.status);
            setRemoteSlots(nextArr);
            setSlotScreenFrames((prev) =>
              prev.map((frame, idx) => (nextArr[idx]?.status === 'IDLE' ? null : frame))
            );
            const focused = nextArr[activeSlotRef.current];
            if (focused) {
              setRemoteState(focused);
            }
            break;
          }
          case 'trusted:updated':
            setTrustedPeers(msg.payload as TrustedPeerRecord[]);
            break;
          case 'history:connections':
            setConnectionHistory(msg.payload as ConnectionHistoryRecord[]);
            break;
          case 'peers:updated':
            setDiscoveredPeers(msg.payload as DiscoveredPeer[]);
            break;
          case 'remote:file_list': {
            const p = msg.payload as { relativePath?: string; entries?: RemoteFileEntry[] };
            setRemotePath(p.relativePath || '');
            setRemoteFiles(p.entries || []);
            break;
          }
          case 'remote:file_preview': {
            const fp = msg.payload as {
              relativePath?: string;
              fileName?: string;
              textPreview?: string | null;
              imageBase64?: string | null;
              mimeType?: string | null;
              sizeBytes?: number;
              error?: string | null;
            };
            setRemoteFilePreview({
              relativePath: fp.relativePath || '',
              fileName: fp.fileName || 'Remote File',
              textPreview: fp.textPreview ?? null,
              imageDataUrl: fp.imageBase64 ? `data:${fp.mimeType || 'image/png'};base64,${fp.imageBase64}` : null,
              mimeType: fp.mimeType ?? null,
              sizeBytes: fp.sizeBytes ?? 0,
              error: fp.error ?? null,
            });
            break;
          }
          case 'remote:file_downloaded': {
            const dl = msg.payload as { fileName?: string };
            refreshLocalFiles(localPathRef.current);
            if (dl?.fileName) {
              pushToast('success', 'Downloaded from Remote Device', dl.fileName);
            }
            break;
          }
          case 'remote:apps':
            setInstalledApps(msg.payload as InstalledAppSummary[]);
            break;
          case 'remote:audio_status': {
            const st = msg.payload as { active?: boolean; source?: AudioSourceMode; sampleRateHz?: number };
            setAudioState((prev) => ({
              ...prev,
              enabled: Boolean(st.active),
              source: st.source || prev.source,
              sampleRateHz: st.sampleRateHz || prev.sampleRateHz,
              liveLevel: st.active ? prev.liveLevel : 0,
            }));
            if (!st.active && audioCtxRef.current) {
              audioCtxRef.current.close().catch(() => {});
              audioCtxRef.current = null;
              nextAudioTimeRef.current = 0;
            }
            break;
          }
          case 'remote:audio_frame': {
            const af = msg.payload as { sampleRateHz?: number; channels?: number; pcmBase64?: string };
            if (!af?.pcmBase64) break;
            try {
              const bin = window.atob(af.pcmBase64);
              const bytes = new Uint8Array(bin.length);
              for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
              const sampleCount = Math.floor(bytes.byteLength / 2);
              if (sampleCount === 0) break;
              const pcmView = new DataView(bytes.buffer, bytes.byteOffset, sampleCount * 2);
              const floatSamples = new Float32Array(sampleCount);
              let sumSq = 0;
              for (let i = 0; i < sampleCount; i += 1) {
                const s = pcmView.getInt16(i * 2, true) / 32768;
                floatSamples[i] = s;
                sumSq += s * s;
              }
              const rms = Math.min(1, Math.sqrt(sumSq / sampleCount) * 3.2);
              setAudioState((prev) => ({
                ...prev,
                liveLevel: rms,
                sampleRateHz: af.sampleRateHz || prev.sampleRateHz,
              }));

              const curAudio = audioStateRef.current;
              if (curAudio.enabled && !curAudio.muted) {
                const AudioCtx =
                  window.AudioContext ||
                  (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
                if (AudioCtx) {
                  if (!audioCtxRef.current) {
                    audioCtxRef.current = new AudioCtx({
                      sampleRate: af.sampleRateHz || curAudio.sampleRateHz || 24000,
                    });
                    nextAudioTimeRef.current = audioCtxRef.current.currentTime;
                  }
                  const ctx = audioCtxRef.current;
                  if (ctx.state === 'suspended') {
                    ctx.resume().catch(() => {});
                  }
                  const ch = Math.max(1, Math.min(2, af.channels || 1));
                  const frames = Math.floor(sampleCount / ch);
                  const buf = ctx.createBuffer(ch, frames, af.sampleRateHz || 24000);
                  for (let c = 0; c < ch; c += 1) {
                    const out = buf.getChannelData(c);
                    for (let i = 0; i < frames; i += 1) {
                      out[i] = floatSamples[i * ch + c];
                    }
                  }
                  const src = ctx.createBufferSource();
                  src.buffer = buf;
                  src.connect(ctx.destination);
                  const startAt = Math.max(ctx.currentTime + 0.01, nextAudioTimeRef.current);
                  src.start(startAt);
                  nextAudioTimeRef.current = startAt + buf.duration;
                }
              }
            } catch {
              // ignore malformed PCM audio packet
            }
            break;
          }
          case 'remote:slot_video': {
            const v = msg.payload as { slotIndex?: number; base64?: string; codec?: string };
            if (typeof v.slotIndex === 'number' && v.base64 && v.codec !== 'h264') {
              const url = `data:image/jpeg;base64,${v.base64}`;
              setSlotScreenFrames((prev) => {
                const next = [...prev];
                next[v.slotIndex!] = url;
                return next;
              });
              if (v.slotIndex === activeSlotRef.current) {
                setLatestScreenFrame(url);
              }
            }
            break;
          }
          case 'remote:video': {
            const v = msg.payload as { base64?: string; codec?: string };
            if (v.base64 && v.codec !== 'h264') {
              setLatestScreenFrame(`data:image/jpeg;base64,${v.base64}`);
            }
            break;
          }
          case 'remote:screen_frame': {
            const frame = msg.payload as { dataUrl?: string };
            if (frame.dataUrl) setLatestScreenFrame(frame.dataUrl);
            break;
          }
          case 'protocol:log':
            setProtocolLogs((prev) => [msg.payload as ProtocolLogEntry, ...prev.slice(0, 79)]);
            break;
          case 'protocol:logs_cleared':
            setProtocolLogs([]);
            break;
          case 'anytime:state': {
            const nextAnytime = msg.payload as AnytimeMobileState;
            if (nextAnytime.connectedMobiles.length > prevMobileCountRef.current) {
              const latest = nextAnytime.connectedMobiles[nextAnytime.connectedMobiles.length - 1];
              pushToast(
                'success',
                'Mobile Controller Connected',
                latest ? `${latest.deviceName} (${latest.ip})` : 'Phone linked via LAN/Hotspot'
              );
            }
            prevMobileCountRef.current = nextAnytime.connectedMobiles.length;
            setAnytimeMobile(nextAnytime);
            break;
          }
          case 'desktop:command': {
            const cmd = msg.payload as MobileCommandPayload & {
              fromDevice?: string;
              timestampMs?: number;
            };
            cmdSeqRef.current += 1;
            setIncomingMobileCommand({ ...cmd, seqId: cmdSeqRef.current });
            if (cmd.kind !== 'cursor_move') {
              const summary =
                cmd.kind === 'switch_tab'
                  ? `Switched view to ${cmd.tab}`
                  : cmd.kind === 'run_speed_test'
                  ? 'Triggered Speed Test'
                  : cmd.kind === 'clipboard_push'
                  ? `Clipboard: ${cmd.text.slice(0, 48)}`
                  : cmd.kind === 'key_text'
                  ? `Typed "${cmd.text}"`
                  : cmd.kind === 'cursor_click'
                  ? `${cmd.button === 'right' ? 'Right' : 'Left'} click (${(cmd.xNorm * 100).toFixed(0)}%, ${(cmd.yNorm * 100).toFixed(0)}%)`
                  : cmd.kind === 'scroll'
                  ? `Scroll ${cmd.deltaY > 0 ? 'Down' : 'Up'}`
                  : `Action: ${cmd.kind}`;
              setMobileCommandHistory((prev) => [
                {
                  id: `${Date.now()}-${cmdSeqRef.current}`,
                  summary,
                  fromDevice: cmd.fromDevice || 'Mobile',
                  timestampMs: cmd.timestampMs || Date.now(),
                },
                ...prev.slice(0, 29),
              ]);
            }
            break;
          }
        }
      };

      ws.onclose = () => {
        if (!closed) {
          timer = window.setTimeout(connectWs, 1500);
        }
      };
    };

    connectWs();
    return () => {
      closed = true;
      if (timer) window.clearTimeout(timer);
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      if (audioCtxRef.current) {
        audioCtxRef.current.close().catch(() => {});
        audioCtxRef.current = null;
      }
      wsRef.current?.close();
    };
  }, [pushToast, refreshLocalFiles]);

  // Real HTTP Speed Test Engine (mirrors InternetSpeedTester.kt)
  const runSpeedTest = useCallback(
    async (overrideMode?: 'cloudflare' | 'local') => {
      if (overrideMode && overrideMode !== speedEndpointMode) {
        setSpeedEndpointMode(overrideMode);
      }
      const activeMode = overrideMode || speedEndpointMode;
      speedAbortRef.current?.abort();
      const ac = new AbortController();
      speedAbortRef.current = ac;

      const useCf = activeMode === 'cloudflare';
      const endpointLabel = useCf ? 'speed.cloudflare.com' : 'Local LAN Relay';

    setLiveSpeedState({
      phase: 'MEASURING_PING',
      progress: 0.06,
      pingMs: null,
      jitterMs: null,
      downloadMbps: null,
      uploadMbps: null,
      endpointLabel,
      errorMessage: null,
      lastMeasuredAtMs: null,
    });

    try {
      const rtts: number[] = [];
      const pingUrl = useCf ? '/api/speed/cf-down?bytes=0' : '/api/speed/ping';
      for (let i = 0; i < 6; i++) {
        if (ac.signal.aborted) return;
        const t0 = performance.now();
        const r = await fetch(`${pingUrl}${pingUrl.includes('?') ? '&' : '?'}t=${Date.now()}-${i}`, {
          cache: 'no-store',
          signal: ac.signal,
        });
        if (!r.ok) throw new Error(`Probe failed (${r.status})`);
        await r.arrayBuffer();
        const rtt = Math.max(0.4, performance.now() - t0);
        rtts.push(rtt);

        const avg = rtts.reduce((a, b) => a + b, 0) / rtts.length;
        let diffSum = 0;
        for (let k = 1; k < rtts.length; k++) diffSum += Math.abs(rtts[k] - rtts[k - 1]);
        const jitter = rtts.length > 1 ? diffSum / (rtts.length - 1) : 0;

        setLiveSpeedState((prev) => ({
          ...prev,
          progress: 0.06 + ((i + 1) / 6) * 0.18,
          pingMs: avg,
          jitterMs: jitter,
        }));
      }

      const finalPing = rtts.reduce((a, b) => a + b, 0) / rtts.length;
      let jitterSum = 0;
      for (let k = 1; k < rtts.length; k++) jitterSum += Math.abs(rtts[k] - rtts[k - 1]);
      const finalJitter = rtts.length > 1 ? jitterSum / (rtts.length - 1) : 0;

      // Download Phase
      setLiveSpeedState((prev) => ({
        ...prev,
        phase: 'MEASURING_DOWNLOAD',
        progress: 0.28,
        pingMs: finalPing,
        jitterMs: finalJitter,
      }));

      const downSizes = useCf ? [2_000_000, 6_000_000] : [4_000_000, 8_000_000];
      let totalDownBytes = 0;
      let totalDownMs = 0;

      for (let idx = 0; idx < downSizes.length; idx++) {
        if (ac.signal.aborted) return;
        const size = downSizes[idx];
        const url = useCf
          ? `/api/speed/cf-down?bytes=${size}&t=${Date.now()}`
          : `/api/speed/down?bytes=${size}&t=${Date.now()}`;
        const t0 = performance.now();
        const resp = await fetch(url, { cache: 'no-store', signal: ac.signal });
        if (!resp.ok) throw new Error(`Download probe failed (${resp.status})`);
        const buf = await resp.arrayBuffer();
        const dt = Math.max(1, performance.now() - t0);
        totalDownBytes += buf.byteLength;
        totalDownMs += dt;

        const mbps = (totalDownBytes * 8) / (totalDownMs / 1000) / 1_000_000;
        setLiveSpeedState((prev) => ({
          ...prev,
          progress: 0.3 + ((idx + 1) / downSizes.length) * 0.34,
          downloadMbps: mbps,
        }));
      }

      const finalDownloadMbps = (totalDownBytes * 8) / (totalDownMs / 1000) / 1_000_000;

      // Upload Phase
      setLiveSpeedState((prev) => ({
        ...prev,
        phase: 'MEASURING_UPLOAD',
        progress: 0.68,
        downloadMbps: finalDownloadMbps,
      }));

      const upSizes = useCf ? [1_000_000, 2_000_000] : [2_000_000, 4_000_000];
      let totalUpBytes = 0;
      let totalUpMs = 0;

      for (let idx = 0; idx < upSizes.length; idx++) {
        if (ac.signal.aborted) return;
        const size = upSizes[idx];
        const payload = new Uint8Array(size);
        const url = useCf ? '/api/speed/cf-up' : '/api/speed/up';
        const t0 = performance.now();
        const resp = await fetch(url, {
          method: 'POST',
          body: payload,
          headers: { 'Content-Type': 'application/octet-stream' },
          signal: ac.signal,
        });
        if (!resp.ok) throw new Error(`Upload probe failed (${resp.status})`);
        const dt = Math.max(1, performance.now() - t0);
        totalUpBytes += size;
        totalUpMs += dt;

        const upMbps = (totalUpBytes * 8) / (totalUpMs / 1000) / 1_000_000;
        setLiveSpeedState((prev) => ({
          ...prev,
          progress: 0.7 + ((idx + 1) / upSizes.length) * 0.28,
          uploadMbps: upMbps,
        }));
      }

      const finalUploadMbps = (totalUpBytes * 8) / (totalUpMs / 1000) / 1_000_000;
      const now = Date.now();

      setLiveSpeedState({
        phase: 'COMPLETED',
        progress: 1,
        pingMs: finalPing,
        jitterMs: finalJitter,
        downloadMbps: finalDownloadMbps,
        uploadMbps: finalUploadMbps,
        endpointLabel,
        errorMessage: null,
        lastMeasuredAtMs: now,
      });

      if (currentUser) {
        const savedRes = await fetch('/api/speed/history', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            downloadMbps: finalDownloadMbps,
            uploadMbps: finalUploadMbps,
            pingMs: finalPing,
            jitterMs: finalJitter,
            transportLabel: networkDiagnostics?.transportLabel || 'LAN / Wi-Fi',
            endpointLabel,
          }),
        });
        if (savedRes.ok) {
          const rec = (await savedRes.json()) as SpeedTestRecord;
          setSpeedHistory((prev) => [rec, ...prev]);
        }
      }
    } catch (err) {
      if (ac.signal.aborted) return;
      setLiveSpeedState((prev) => ({
        ...prev,
        phase: 'FAILED',
        progress: 0,
        errorMessage:
          err instanceof Error
            ? `${err.message}. Switch endpoint to Local LAN Relay if offline.`
            : 'Speed test failed.',
      }));
    }
  }, [currentUser, networkDiagnostics?.transportLabel, speedEndpointMode]);

  const cancelSpeedTest = useCallback(() => {
    speedAbortRef.current?.abort();
    setLiveSpeedState((prev) => ({
      ...prev,
      phase: 'IDLE',
      progress: 0,
    }));
  }, []);

  // Auth actions
  const clearAuthFeedback = useCallback(() => {
    setAuthError(null);
    setAuthNotice(null);
  }, []);

  const loginNormal = useCallback(async (username: string, password: string) => {
    setAuthBusy(true);
    setAuthError(null);
    setAuthNotice(null);
    try {
      const res = await fetch('/api/auth/login-normal', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Login failed');
      setCurrentUser(data.user);
      setAuthNotice(`Signed in as ${data.user.username} (Normal Account).`);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Login failed');
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const registerNormal = useCallback(async (username: string, password: string) => {
    setAuthBusy(true);
    setAuthError(null);
    setAuthNotice(null);
    try {
      const res = await fetch('/api/auth/register-normal', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Registration failed');
      setCurrentUser(data.user);
      setAuthNotice(`Normal Account created for ${data.user.username}.`);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Registration failed');
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const validateActivationCode = useCallback(async (activationCode: string): Promise<boolean> => {
    setAuthError(null);
    const res = await fetch('/api/auth/validate-activation', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ activationCode }),
    });
    const data = await res.json();
    if (!data.valid) {
      setAuthError('Invalid Advanced activation code.');
      return false;
    }
    setAuthNotice('Activation code verified. Complete your Advanced Account registration.');
    return true;
  }, []);

  const registerAdvanced = useCallback(
    async (activationCode: string, username: string, password: string) => {
      setAuthBusy(true);
      setAuthError(null);
      setAuthNotice(null);
      try {
        const res = await fetch('/api/auth/register-advanced', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ activationCode, username, password }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Registration failed');
        setCurrentUser(data.user);
        setAuthNotice(`Advanced Account unlocked for ${data.user.username}.`);
      } catch (err) {
        setAuthError(err instanceof Error ? err.message : 'Registration failed');
      } finally {
        setAuthBusy(false);
      }
    },
    []
  );

  const loginAdvanced = useCallback(async (username: string, password: string) => {
    setAuthBusy(true);
    setAuthError(null);
    setAuthNotice(null);
    try {
      const res = await fetch('/api/auth/login-advanced', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Login failed');
      setCurrentUser(data.user);
      setAuthNotice(`Signed in as ${data.user.username} (Advanced Account).`);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Login failed');
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const logout = useCallback(async () => {
    await fetch('/api/auth/logout', { method: 'POST' });
    setCurrentUser(null);
    setAuthNotice('Signed out cleanly.');
  }, []);

  const updatePreferences = useCallback(async (patch: Partial<DesktopPreferences>) => {
    setPreferences((prev) => ({ ...prev, ...patch }));
    const res = await fetch('/api/preferences', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    if (res.ok) {
      setPreferences(await res.json());
    }
  }, []);

  const deleteSpeedRecord = useCallback(async (id: string) => {
    await fetch(`/api/speed/history/${encodeURIComponent(id)}`, { method: 'DELETE' });
    setSpeedHistory((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const clearSpeedHistory = useCallback(async () => {
    await fetch('/api/speed/history', { method: 'DELETE' });
    setSpeedHistory((prev) =>
      currentUser ? prev.filter((item) => item.username !== currentUser.username) : []
    );
  }, [currentUser]);

  // Host Mode actions
  const toggleHostDiscoverable = useCallback(async (discoverable: boolean) => {
    const res = await fetch('/api/host/toggle', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ discoverable }),
    });
    if (res.ok) setHostState(await res.json());
  }, []);

  const rotateHostPin = useCallback(async () => {
    const res = await fetch('/api/host/rotate-pin', { method: 'POST' });
    if (res.ok) setHostState(await res.json());
  }, []);

  const approveHostPairing = useCallback(async (durationKey: TrustDurationKey) => {
    const res = await fetch('/api/host/approve', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ durationKey }),
    });
    if (res.ok) setHostState(await res.json());
  }, []);

  const denyHostPairing = useCallback(async () => {
    const res = await fetch('/api/host/deny', { method: 'POST' });
    if (res.ok) setHostState(await res.json());
  }, []);

  const setHostScreenSharing = useCallback(async (sharing: boolean) => {
    const res = await fetch('/api/host/share-screen', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sharing }),
    });
    if (res.ok) setHostState(await res.json());
  }, []);

  const emergencyStopHost = useCallback(async () => {
    const res = await fetch('/api/host/emergency-stop', { method: 'POST' });
    if (res.ok) setHostState(await res.json());
  }, []);

  // Remote Controller actions (4-slot aware)
  const selectRemoteSlot = useCallback(
    async (slotIndex: number) => {
      const clamped = Math.max(0, Math.min(3, slotIndex));
      setActiveRemoteSlot(clamped);
      activeSlotRef.current = clamped;
      setRemoteState(remoteSlots[clamped] || { status: 'IDLE' });
      setLatestScreenFrame(slotScreenFrames[clamped] || null);
      await fetch('/api/remote/active-slot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ slotIndex: clamped }),
      }).catch(() => {});
    },
    [remoteSlots, slotScreenFrames]
  );

  const connectManualPeer = useCallback(
    async (params: {
      peerId?: string;
      deviceName?: string;
      platform?: string;
      host: string;
      port: number;
      pin?: string;
      durationKey: TrustDurationKey;
      slotIndex?: number;
    }) => {
      const targetSlot = params.slotIndex ?? activeSlotRef.current;
      try {
        const res = await fetch('/api/remote/connect', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...params, slotIndex: targetSlot }),
        });
        const data = await res.json();
        if (!res.ok) {
          pushToast('error', 'Connection Failed', data.error || 'Could not connect to peer.');
          return;
        }
        setRemoteSlots((prev) => {
          const next = [...prev];
          next[targetSlot] = data;
          return next;
        });
        if (targetSlot === activeSlotRef.current) {
          setRemoteState(data);
        }
      } catch {
        pushToast('error', 'Connection Failed', 'Unable to reach local server.');
      }
    },
    [pushToast]
  );

  const connectQrUri = useCallback(
    async (qrUri: string, durationKey: TrustDurationKey, slotIndex?: number) => {
      const targetSlot = slotIndex ?? activeSlotRef.current;
      try {
        const res = await fetch('/api/remote/connect', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ qrUri, durationKey, slotIndex: targetSlot }),
        });
        const data = await res.json();
        if (!res.ok) return { ok: false, error: data.error as string };
        setRemoteSlots((prev) => {
          const next = [...prev];
          next[targetSlot] = data;
          return next;
        });
        if (targetSlot === activeSlotRef.current) {
          setRemoteState(data);
        }
        return { ok: true };
      } catch {
        return { ok: false, error: 'Failed to submit QR URI.' };
      }
    },
    []
  );

  const submitPairingPin = useCallback(
    async (pin: string, durationKey: TrustDurationKey, slotIndex?: number) => {
      const targetSlot = slotIndex ?? activeSlotRef.current;
      try {
        const res = await fetch('/api/remote/submit-pin', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ pin, durationKey, slotIndex: targetSlot }),
        });
        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          pushToast('error', 'Invalid PIN', data.error || 'Enter a valid 6-digit numeric PIN.');
        }
      } catch {
        pushToast('error', 'PIN Submission Failed', 'Network error while verifying PIN.');
      }
    },
    [pushToast]
  );

  const disconnectRemote = useCallback(async (slotIndex?: number) => {
    const targetSlot = slotIndex ?? activeSlotRef.current;
    const res = await fetch('/api/remote/disconnect', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ slotIndex: targetSlot }),
    });
    if (res.ok) {
      const data = await res.json();
      setRemoteSlots((prev) => {
        const next = [...prev];
        next[targetSlot] = data;
        return next;
      });
      setSlotScreenFrames((prev) => {
        const next = [...prev];
        next[targetSlot] = null;
        return next;
      });
      if (targetSlot === activeSlotRef.current) {
        setRemoteState(data);
        setLatestScreenFrame(null);
      }
    }
  }, []);

  const disconnectAllRemote = useCallback(async () => {
    const res = await fetch('/api/remote/disconnect', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ all: true }),
    });
    if (res.ok) {
      setRemoteSlots([
        { status: 'IDLE' },
        { status: 'IDLE' },
        { status: 'IDLE' },
        { status: 'IDLE' },
      ]);
      setSlotScreenFrames([null, null, null, null]);
      setRemoteState({ status: 'IDLE' });
      setLatestScreenFrame(null);
    }
  }, []);

  const sendRemoteControl = useCallback(
    async (payload: Record<string, unknown>, slotIndex?: number) => {
      const targetSlot = slotIndex ?? activeSlotRef.current;
      await fetch('/api/remote/input', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...payload, slotIndex: targetSlot }),
      });
    },
    []
  );

  const sendSystemAction = useCallback(async (action: SystemActionType, slotIndex?: number) => {
    const targetSlot = slotIndex ?? activeSlotRef.current;
    await fetch('/api/remote/system-action', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, slotIndex: targetSlot }),
    });
  }, []);

  // Trust & History management
  const updatePeerTrustDuration = useCallback(async (peerId: string, durationKey: TrustDurationKey) => {
    const res = await fetch(`/api/trusted/${encodeURIComponent(peerId)}/duration`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ durationKey }),
    });
    if (res.ok) setTrustedPeers(await res.json());
  }, []);

  const revokePeer = useCallback(async (peerId: string) => {
    const res = await fetch(`/api/trusted/${encodeURIComponent(peerId)}/revoke`, {
      method: 'POST',
    });
    if (res.ok) setTrustedPeers(await res.json());
  }, []);

  const deleteTrustedPeer = useCallback(async (peerId: string) => {
    const res = await fetch(`/api/trusted/${encodeURIComponent(peerId)}`, { method: 'DELETE' });
    if (res.ok) setTrustedPeers(await res.json());
  }, []);

  const clearConnectionHistory = useCallback(async () => {
    await fetch('/api/connections/history', { method: 'DELETE' });
    setConnectionHistory([]);
  }, []);

  const saveScreenTimePolicy = useCallback(
    async (policy: ScreenTimePolicy) => {
      const res = await fetch('/api/screentime', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(policy),
      });
      if (res.ok) {
        setScreenTimePolicy(await res.json());
        pushToast('success', 'Screen Time Policy Saved');
      } else {
        pushToast('error', 'Failed to Save Policy');
      }
    },
    [pushToast]
  );

  // File manager actions
  const createLocalFolder = useCallback(
    async (name: string) => {
      const res = await fetch('/api/files/folder', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ relativePath: localPath, name }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setLocalFiles(data.entries || []);
        pushToast('success', 'Folder Created', name);
      } else {
        pushToast('error', 'Create Folder Failed', data.error || 'Could not create folder.');
      }
    },
    [localPath, pushToast]
  );

  const createLocalNote = useCallback(
    async (name: string, content: string) => {
      const res = await fetch('/api/files/note', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ relativePath: localPath, name, content }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setLocalFiles(data.entries || []);
        pushToast('success', 'Note Saved', name);
      } else {
        pushToast('error', 'Save Note Failed', data.error || 'Could not save note.');
      }
    },
    [localPath, pushToast]
  );

  const uploadLocalFiles = useCallback(
    async (fileList: FileList | File[]) => {
      const arr = Array.from(fileList);
      let uploaded = 0;
      for (const file of arr) {
        const fd = new FormData();
        fd.append('file', file);
        const res = await fetch(`/api/files/upload?dir=${encodeURIComponent(localPath)}`, {
          method: 'POST',
          body: fd,
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok) {
          setLocalFiles(data.entries || []);
          uploaded += 1;
        } else {
          pushToast('error', `Upload Failed: ${file.name}`, data.error || 'Error saving file.');
        }
      }
      if (uploaded > 0) {
        pushToast('success', `Uploaded ${uploaded} File${uploaded > 1 ? 's' : ''}`);
      }
    },
    [localPath, pushToast]
  );

  const renameLocalFile = useCallback(
    async (relativePath: string, newName: string): Promise<boolean> => {
      const res = await fetch('/api/files/rename', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ relativePath, newName }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setLocalFiles(data.entries || []);
        pushToast('success', 'Renamed Item', newName);
        return true;
      }
      pushToast('error', 'Rename Failed', data.error || 'Could not rename item.');
      return false;
    },
    [pushToast]
  );

  const batchDeleteLocalFiles = useCallback(
    async (relativePaths: string[]) => {
      const res = await fetch('/api/files/batch-delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ relativePaths, currentDir: localPath }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setLocalFiles(data.entries || []);
        pushToast('info', `Deleted ${data.deletedCount ?? relativePaths.length} Item(s)`);
      } else {
        pushToast('error', 'Batch Delete Failed', data.error || 'Could not remove selected items.');
      }
    },
    [localPath, pushToast]
  );

  const deleteLocalFile = useCallback(
    async (relativePath: string) => {
      const res = await fetch(`/api/files?path=${encodeURIComponent(relativePath)}`, {
        method: 'DELETE',
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setLocalFiles(data.entries || []);
        pushToast('info', 'Removed Item', relativePath.split('/').pop());
      } else {
        pushToast('error', 'Delete Failed', data.error || 'Could not remove item.');
      }
    },
    [pushToast]
  );

  const previewLocalFile = useCallback(
    async (relativePath: string) => {
      const res = await fetch(`/api/files/preview?path=${encodeURIComponent(relativePath)}`);
      if (res.ok) {
        setFilePreview(await res.json());
      } else {
        const data = await res.json().catch(() => ({}));
        pushToast('error', 'Preview Unavailable', data.error || 'Failed to read file.');
      }
    },
    [pushToast]
  );

  const sendHostScreenFrame = useCallback((dataUrl: string) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'host:screen_frame', payload: { dataUrl } }));
    }
  }, []);

  const toggleAnytimeMobile = useCallback(
    async (patch: {
      enabled?: boolean;
      autoApproveTrusted?: boolean;
      autoApproveSameLan?: boolean;
    }) => {
      const res = await fetch('/api/mobile-bridge/toggle', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      });
      if (res.ok) setAnytimeMobile(await res.json());
    },
    []
  );

  const rescanLan = useCallback(async () => {
    setLanScanning(true);
    try {
      const res = await fetch('/api/lan/rescan', { method: 'POST' });
      if (res.ok) {
        const data = await res.json();
        setDiscoveredPeers(data.peers || []);
      }
    } finally {
      setLanScanning(false);
    }
  }, []);

  const triggerAutoConnectLan = useCallback(
    async (options?: { slotIndex?: number; connectAll?: boolean }) => {
      setLanScanning(true);
      try {
        const res = await fetch('/api/remote/auto-connect', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            slotIndex: options?.slotIndex ?? activeSlotRef.current,
            connectAll: Boolean(options?.connectAll),
          }),
        });
        const data = await res.json();
        if (Array.isArray(data.peers)) {
          setDiscoveredPeers(data.peers);
        }
        if (Array.isArray(data.controllerSlots)) {
          const idle: RemoteConnectionState = { status: 'IDLE' };
          const nextArr: RemoteConnectionState[] = [0, 1, 2, 3].map(
            (i) =>
              (data.controllerSlots as RemoteSlotSnapshot[]).find((s) => s.slotIndex === i)
                ?.state ?? idle
          );
          setRemoteSlots(nextArr);
        }
        if (data.controllerState) {
          setRemoteState(data.controllerState);
        }
        if (data.alreadyConnected) {
          pushToast('success', 'Already Connected on LAN', 'Encrypted session is active.');
        } else if (data.ok && options?.connectAll) {
          pushToast(
            'success',
            `Connecting Multi-Device Screens`,
            `${data.connectedCount || 1} device(s) paired into Quad Monitor`
          );
        } else if (data.ok && data.matchedPeer) {
          pushToast(
            'success',
            `Auto-Connecting ${data.matchedPeer.deviceName}`,
            `${data.matchedPeer.host}:${data.matchedPeer.port}`
          );
        } else {
          pushToast(
            'info',
            'Same-Network Scan Complete',
            data.message ||
              'Enable Host Mode or Mobile Control on your other device on the same Wi-Fi/Hotspot.'
          );
        }
      } catch {
        pushToast('error', 'Auto-Connect Failed', 'Could not trigger local network scan.');
      } finally {
        setLanScanning(false);
      }
    },
    [pushToast]
  );

  const probeNetworkPeer = useCallback(
    async (host: string, port: number): Promise<PeerProbeResult> => {
      try {
        const res = await fetch('/api/network/probe', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ host, port }),
        });
        const data = (await res.json()) as PeerProbeResult;
        if (!res.ok) {
          return { host, port, reachable: false, rttMs: null, error: data.error || 'Invalid target' };
        }
        return data;
      } catch {
        return { host, port, reachable: false, rttMs: null, error: 'Probe request failed' };
      }
    },
    []
  );

  const clearProtocolLogs = useCallback(async () => {
    const res = await fetch('/api/protocol-logs', { method: 'DELETE' });
    if (res.ok) setProtocolLogs([]);
  }, []);

  const refreshRemoteFiles = useCallback(
    async (relPath = '') => {
      setRemotePath(relPath);
      const res = await fetch(`/api/remote/files/list?path=${encodeURIComponent(relPath)}`);
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        pushToast('error', 'Remote List Failed', data.error || 'Device not connected.');
      }
    },
    [pushToast]
  );

  const createRemoteFolder = useCallback(
    async (name: string) => {
      const res = await fetch('/api/remote/files/folder', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ relativePath: remotePath, name }),
      });
      if (res.ok) {
        pushToast('success', 'Requested Remote Folder', name);
      } else {
        const data = await res.json().catch(() => ({}));
        pushToast('error', 'Remote Folder Failed', data.error || 'Peer unavailable.');
      }
    },
    [pushToast, remotePath]
  );

  const renameRemoteFile = useCallback(
    async (relPath: string, newName: string): Promise<boolean> => {
      const res = await fetch('/api/remote/files/rename', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ relativePath: relPath, newName }),
      });
      if (res.ok) {
        pushToast('success', 'Requested Remote Rename', newName);
        return true;
      }
      const data = await res.json().catch(() => ({}));
      pushToast('error', 'Remote Rename Failed', data.error || 'Peer unavailable.');
      return false;
    },
    [pushToast]
  );

  const previewRemoteFile = useCallback(
    async (relPath: string) => {
      const res = await fetch('/api/remote/files/action', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'PREVIEW_TEXT', relativePath: relPath }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        pushToast('error', 'Remote Preview Failed', data.error || 'Connect to a TLS peer first.');
      }
    },
    [pushToast]
  );

  const deleteRemoteFile = useCallback(
    async (relPath: string) => {
      const res = await fetch('/api/remote/files/action', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'DELETE', relativePath: relPath }),
      });
      if (res.ok) {
        await fetch(`/api/remote/files/list?path=${encodeURIComponent(remotePath)}`);
        pushToast('info', 'Removed Remote Item');
      } else {
        const data = await res.json().catch(() => ({}));
        pushToast('error', 'Remote Delete Failed', data.error || 'Peer unavailable.');
      }
    },
    [pushToast, remotePath]
  );

  const downloadRemoteFile = useCallback(
    async (relPath: string) => {
      const res = await fetch('/api/remote/files/download', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ relativePath: relPath }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        pushToast('error', 'Download Request Failed', data.error || 'Connect to a TLS peer first.');
      }
    },
    [pushToast]
  );

  const pushLocalFileToRemote = useCallback(
    async (relPath: string) => {
      const res = await fetch('/api/remote/files/push', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ relativePath: relPath, destinationDirPath: remotePath }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        pushToast('success', 'Sent to Remote Device', data.fileName || relPath.split('/').pop());
      } else {
        pushToast('error', 'Transfer Failed', data.error || 'Connect to a TLS peer first.');
      }
    },
    [pushToast, remotePath]
  );

  const toggleRemoteAudio = useCallback(
    async (enabled: boolean, source: AudioSourceMode) => {
      const res = await fetch('/api/remote/audio-control', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled, source }),
      });
      if (res.ok) {
        setAudioState((prev) => ({
          ...prev,
          enabled,
          source,
          liveLevel: enabled ? prev.liveLevel : 0,
        }));
        if (!enabled && audioCtxRef.current) {
          audioCtxRef.current.close().catch(() => {});
          audioCtxRef.current = null;
          nextAudioTimeRef.current = 0;
        }
      } else {
        const data = await res.json().catch(() => ({}));
        pushToast('error', 'Audio Control Failed', data.error || 'Connect to a remote peer first.');
      }
    },
    [pushToast]
  );

  const setAudioMuted = useCallback((muted: boolean) => {
    setAudioState((prev) => ({ ...prev, muted }));
  }, []);

  const refreshRecordings = useCallback(async () => {
    const res = await fetch('/api/audio/recordings');
    if (res.ok) {
      const data = await res.json();
      setRecordings(data.recordings || []);
    }
  }, []);

  const uploadRecordingBlob = useCallback(
    async (blob: Blob, filename: string) => {
      const fd = new FormData();
      fd.append('audio', blob, filename);
      const res = await fetch('/api/audio/recordings', { method: 'POST', body: fd });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setRecordings(data.recordings || []);
        pushToast('success', 'Recording Saved', filename);
      } else {
        pushToast('error', 'Recording Save Failed', data.error || 'Could not save audio clip.');
      }
    },
    [pushToast]
  );

  const deleteRecording = useCallback(
    async (name: string) => {
      const res = await fetch(`/api/audio/recordings/${encodeURIComponent(name)}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        const data = await res.json();
        setRecordings(data.recordings || []);
        pushToast('info', 'Recording Deleted', name);
      }
    },
    [pushToast]
  );

  const rotateAnytimePin = useCallback(async () => {
    const res = await fetch('/api/mobile-bridge/rotate-pin', { method: 'POST' });
    if (res.ok) setAnytimeMobile(await res.json());
  }, []);

  const revokeMobileToken = useCallback(async (token: string) => {
    const res = await fetch('/api/mobile-bridge/revoke', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token }),
    });
    if (res.ok) setAnytimeMobile(await res.json());
  }, []);

  const syncDesktopStateToMobiles = useCallback((state: Record<string, unknown>) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'desktop:state_sync', payload: state }));
    }
  }, []);

  return {
    loading,
    identity,
    currentUser,
    preferences,
    networkDiagnostics,
    networkLoading,
    liveSpeedState,
    speedEndpointMode,
    speedHistory,
    trustedPeers,
    connectionHistory,
    discoveredPeers,
    lanScanning,
    screenTimePolicy,
    hostState,
    remoteState,
    remoteSlots,
    activeRemoteSlot,
    slotScreenFrames,
    localFiles,
    localPath,
    remoteFiles,
    remotePath,
    filePreview,
    remoteFilePreview,
    installedApps,
    recordings,
    audioState,
    protocolLogs,
    latestScreenFrame,
    localIpv4,
    anytimeMobile,
    incomingMobileCommand,
    mobileCommandHistory,
    authBusy,
    authError,
    authNotice,
    appToast,
    dismissToast,
    pushToast,
    setSpeedEndpointMode,
    setFilePreview,
    setRemoteFilePreview,
    refreshNetwork,
    rescanLan,
    triggerAutoConnectLan,
    probeNetworkPeer,
    clearProtocolLogs,
    refreshLocalFiles,
    refreshRemoteFiles,
    createRemoteFolder,
    renameRemoteFile,
    previewRemoteFile,
    deleteRemoteFile,
    downloadRemoteFile,
    pushLocalFileToRemote,
    toggleRemoteAudio,
    setAudioMuted,
    refreshRecordings,
    uploadRecordingBlob,
    deleteRecording,
    runSpeedTest,
    cancelSpeedTest,
    clearAuthFeedback,
    loginNormal,
    registerNormal,
    validateActivationCode,
    registerAdvanced,
    loginAdvanced,
    logout,
    updatePreferences,
    deleteSpeedRecord,
    clearSpeedHistory,
    toggleHostDiscoverable,
    rotateHostPin,
    approveHostPairing,
    denyHostPairing,
    setHostScreenSharing,
    emergencyStopHost,
    selectRemoteSlot,
    connectManualPeer,
    connectQrUri,
    submitPairingPin,
    disconnectRemote,
    disconnectAllRemote,
    sendRemoteControl,
    sendSystemAction,
    updatePeerTrustDuration,
    revokePeer,
    deleteTrustedPeer,
    clearConnectionHistory,
    saveScreenTimePolicy,
    createLocalFolder,
    createLocalNote,
    uploadLocalFiles,
    renameLocalFile,
    batchDeleteLocalFiles,
    deleteLocalFile,
    previewLocalFile,
    sendHostScreenFrame,
    toggleAnytimeMobile,
    rotateAnytimePin,
    revokeMobileToken,
    syncDesktopStateToMobiles,
  };
}
