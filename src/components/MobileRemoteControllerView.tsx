import {
  ArrowDown,
  ArrowUp,
  ClipboardPaste,
  Download,
  FolderOpen,
  FolderPlus,
  Gauge,
  Laptop,
  Monitor,
  MousePointerClick,
  Send,
  Smartphone,
  Trash2,
  Unplug,
  Upload,
  Volume2,
  VolumeX,
  Wifi,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { LiveSpeedState, MobileCommandPayload, RemoteFileEntry, SpecialKeyName } from '../types';
import { formatBytes } from '../utils/format';

const STORAGE_TOKEN_KEY = 'wifilink_mobile_token';
const STORAGE_DEVICE_NAME_KEY = 'wifilink_mobile_name';

type MobileTab = 'trackpad' | 'control' | 'files' | 'device';

interface MobileRemoteControllerViewProps {
  onExitMobileMode: () => void;
}

interface SyncedDesktopState {
  activeRoute: string;
  liveSpeedState: LiveSpeedState | null;
  clipboardText?: string;
}

export function MobileRemoteControllerView({
  onExitMobileMode,
}: MobileRemoteControllerViewProps) {
  const [authState, setAuthState] = useState<
    'CHECKING' | 'PAIR_REQUIRED' | 'CONNECTED'
  >('CHECKING');
  const [pinInput, setPinInput] = useState('');
  const [deviceNameInput, setDeviceNameInput] = useState(
    () =>
      (typeof window !== 'undefined' &&
        window.localStorage.getItem(STORAGE_DEVICE_NAME_KEY)) ||
      'My Phone'
  );
  const [authError, setAuthError] = useState<string | null>(null);
  const [pairingBusy, setPairingBusy] = useState(false);

  const [desktopMeta, setDesktopMeta] = useState<{
    desktopName: string;
    localIpv4: string;
  }>({ desktopName: 'WiFiLink Desktop', localIpv4: '127.0.0.1' });

  const [activeTab, setActiveTab] = useState<MobileTab>('trackpad');
  const [syncedState, setSyncedState] = useState<SyncedDesktopState>({
    activeRoute: 'speed',
    liveSpeedState: null,
  });
  const [screenFrameUrl, setScreenFrameUrl] = useState<string | null>(null);
  const [textToType, setTextToType] = useState('');
  const [clipboardInput, setClipboardInput] = useState('');
  const [actionFeedback, setActionFeedback] = useState<string | null>(null);

  const [files, setFiles] = useState<RemoteFileEntry[]>([]);
  const [filesPath, setFilesPath] = useState('');
  const [filesBusy, setFilesBusy] = useState(false);
  const [newFolderDraft, setNewFolderDraft] = useState('');
  const [showMobileFolderInput, setShowMobileFolderInput] = useState(false);

  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);
  const manualUnpairRef = useRef(false);
  const lastMoveSentRef = useRef(0);
  const pointerDownPosRef = useRef<{ x: number; y: number; time: number } | null>(
    null
  );
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const connectWebSocket = useCallback((mobileToken: string) => {
    manualUnpairRef.current = false;
    wsRef.current?.close();
    if (reconnectTimerRef.current) {
      window.clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${proto}//${window.location.host}/ws`);
    wsRef.current = ws;

    ws.onopen = () => {
      ws.send(
        JSON.stringify({
          type: 'mobile:controller_auth',
          payload: { mobileToken },
        })
      );
    };

    ws.onmessage = (ev) => {
      let msg: { type?: string; payload?: Record<string, unknown> };
      try {
        msg = JSON.parse(ev.data as string);
      } catch {
        return;
      }
      if (!msg.type) return;

      if (msg.type === 'mobile:auth_ok') {
        const p = msg.payload || {};
        setDesktopMeta({
          desktopName: String(p.desktopName || 'WiFiLink Desktop'),
          localIpv4: String(p.localIpv4 || '127.0.0.1'),
        });
        setAuthState('CONNECTED');
        setAuthError(null);
      } else if (msg.type === 'mobile:auth_error' || msg.type === 'mobile:revoked') {
        const errText = String(msg.payload?.error || msg.payload?.reason || 'Session ended.');
        manualUnpairRef.current = true;
        window.localStorage.removeItem(STORAGE_TOKEN_KEY);
        setAuthError(errText);
        setAuthState('PAIR_REQUIRED');
        ws.close();
      } else if (msg.type === 'desktop:state_sync') {
        setSyncedState(msg.payload as unknown as SyncedDesktopState);
      } else if (msg.type === 'remote:screen_frame') {
        const url = msg.payload?.dataUrl;
        if (typeof url === 'string') setScreenFrameUrl(url);
      }
    };

    ws.onclose = () => {
      if (!manualUnpairRef.current) {
        setAuthState('CHECKING');
        const savedToken = window.localStorage.getItem(STORAGE_TOKEN_KEY);
        if (savedToken) {
          reconnectTimerRef.current = window.setTimeout(() => {
            connectWebSocket(savedToken);
          }, 1500);
        } else {
          setAuthState('PAIR_REQUIRED');
        }
      }
    };
  }, []);

  const attemptPair = useCallback(
    async (opts: {
      mobileToken?: string;
      pin?: string;
      sameLanAuto?: boolean;
      silent?: boolean;
    }) => {
      if (!opts.silent) setPairingBusy(true);
      setAuthError(null);
      try {
        const res = await fetch('/api/mobile-bridge/pair', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            mobileToken: opts.mobileToken || undefined,
            pin: opts.pin || undefined,
            sameLanAuto: Boolean(opts.sameLanAuto),
            deviceName: deviceNameInput.trim() || 'Mobile Controller',
            platform: 'MOBILE_BROWSER',
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          if (opts.mobileToken) {
            window.localStorage.removeItem(STORAGE_TOKEN_KEY);
          }
          if (!opts.silent) {
            setAuthError(data.error || 'Pairing failed.');
          }
          setAuthState('PAIR_REQUIRED');
          return false;
        }
        window.localStorage.setItem(STORAGE_TOKEN_KEY, data.mobileToken);
        window.localStorage.setItem(
          STORAGE_DEVICE_NAME_KEY,
          deviceNameInput.trim() || 'Mobile Controller'
        );
        connectWebSocket(data.mobileToken);
        return true;
      } catch {
        if (!opts.silent) setAuthError('Unable to reach desktop bridge.');
        setAuthState('PAIR_REQUIRED');
        return false;
      } finally {
        setPairingBusy(false);
      }
    },
    [connectWebSocket, deviceNameInput]
  );

  // Auto-pair via saved token, URL PIN, OR same Wi-Fi/Hotspot/LAN instant bridge
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const urlPin = params.get('pin')?.trim() || '';
    const savedToken = window.localStorage.getItem(STORAGE_TOKEN_KEY) || '';

    if (urlPin && /^\d{6}$/.test(urlPin)) {
      setPinInput(urlPin);
    }

    (async () => {
      if (savedToken) {
        const ok = await attemptPair({ mobileToken: savedToken, silent: true });
        if (ok) return;
      }
      if (urlPin && /^\d{6}$/.test(urlPin)) {
        const ok = await attemptPair({ pin: urlPin, silent: true });
        if (ok) return;
      }
      // Try seamless same Wi-Fi / Hotspot / LAN subnet auto-connect
      const sameLanOk = await attemptPair({ sameLanAuto: true, silent: true });
      if (sameLanOk) return;
      setAuthState('PAIR_REQUIRED');
    })();

    return () => {
      manualUnpairRef.current = true;
      if (reconnectTimerRef.current) window.clearTimeout(reconnectTimerRef.current);
      wsRef.current?.close();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const sendCommand = useCallback((cmd: MobileCommandPayload) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'mobile:command', payload: cmd }));
    }
  }, []);

  const showNotice = (text: string) => {
    setActionFeedback(text);
    window.setTimeout(() => setActionFeedback(null), 1800);
  };

  const loadFiles = useCallback(async (relPath = '') => {
    setFilesBusy(true);
    try {
      const res = await fetch(`/api/files/list?path=${encodeURIComponent(relPath)}`);
      if (res.ok) {
        const data = await res.json();
        setFilesPath(data.relativePath || '');
        setFiles(data.entries || []);
      }
    } finally {
      setFilesBusy(false);
    }
  }, []);

  useEffect(() => {
    if (authState === 'CONNECTED' && activeTab === 'files') {
      loadFiles(filesPath);
    }
  }, [activeTab, authState, filesPath, loadFiles]);

  const handleUploadFromPhone = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setFilesBusy(true);
    let failedCount = 0;
    try {
      for (const file of Array.from(fileList)) {
        const fd = new FormData();
        fd.append('file', file);
        const res = await fetch(`/api/files/upload?dir=${encodeURIComponent(filesPath)}`, {
          method: 'POST',
          body: fd,
        });
        if (!res.ok) failedCount++;
      }
      await loadFiles(filesPath);
      showNotice(
        failedCount > 0
          ? `Uploaded with ${failedCount} error(s)`
          : 'Uploaded to desktop shared folder'
      );
    } finally {
      setFilesBusy(false);
    }
  };

  const handleCreateMobileFolder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFolderDraft.trim()) return;
    const res = await fetch('/api/files/folder', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ parentPath: filesPath, name: newFolderDraft.trim() }),
    });
    if (res.ok) {
      setNewFolderDraft('');
      setShowMobileFolderInput(false);
      await loadFiles(filesPath);
      showNotice('Created folder on desktop');
    } else {
      const data = await res.json().catch(() => ({}));
      showNotice(data.error || 'Failed to create folder');
    }
  };

  const handleDeleteMobileFile = async (relPath: string, name: string) => {
    const res = await fetch(`/api/files?path=${encodeURIComponent(relPath)}`, {
      method: 'DELETE',
    });
    if (res.ok) {
      await loadFiles(filesPath);
      showNotice(`Deleted ${name}`);
    } else {
      const data = await res.json().catch(() => ({}));
      showNotice(data.error || 'Delete failed');
    }
  };

  const handleTrackpadPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const xNorm = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    const yNorm = Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height));
    pointerDownPosRef.current = { x: xNorm, y: yNorm, time: Date.now() };
    sendCommand({ kind: 'cursor_move', xNorm, yNorm });
  };

  const handleTrackpadPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.buttons === 0 && e.pointerType === 'mouse') return;
    const now = Date.now();
    if (now - lastMoveSentRef.current < 28) return;
    lastMoveSentRef.current = now;
    const rect = e.currentTarget.getBoundingClientRect();
    const xNorm = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    const yNorm = Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height));
    sendCommand({ kind: 'cursor_move', xNorm, yNorm });
  };

  const handleTrackpadPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const start = pointerDownPosRef.current;
    pointerDownPosRef.current = null;
    if (!start) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const xNorm = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    const yNorm = Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height));
    const dist = Math.hypot(xNorm - start.x, yNorm - start.y);
    if (dist < 0.03 && Date.now() - start.time < 300) {
      sendCommand({ kind: 'cursor_click', xNorm, yNorm, button: 'left' });
    }
  };

  const handleUnpair = () => {
    manualUnpairRef.current = true;
    window.localStorage.removeItem(STORAGE_TOKEN_KEY);
    wsRef.current?.close();
    setAuthState('PAIR_REQUIRED');
  };

  if (authState !== 'CONNECTED') {
    return (
      <div className="slide-enter min-h-screen bg-[#0B1120] text-slate-100 flex flex-col items-center justify-center p-5">
        <div className="w-full max-w-sm bg-[#141D2F] border border-[#22304A] rounded-2xl p-6 space-y-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-lg bg-[#2B7FFF] text-white flex items-center justify-center">
                <Wifi className="w-5 h-5" />
              </div>
              <div>
                <h1 className="text-base font-bold text-white">WiFiLink Mobile</h1>
                <p className="text-xs text-slate-400">Anytime Wi-Fi & Hotspot Remote</p>
              </div>
            </div>
            <button
              type="button"
              onClick={onExitMobileMode}
              className="text-xs text-slate-400 hover:text-white px-2.5 py-1.5 whitespace-nowrap shrink-0"
            >
              Desktop UI
            </button>
          </div>

          {authState === 'CHECKING' ? (
            <div className="py-10 text-center space-y-2">
              <p className="text-sm font-medium text-white">Linking to Desktop…</p>
              <p className="text-xs text-slate-400">
                Checking trusted token & same-LAN auto-connect
              </p>
            </div>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                attemptPair({ pin: pinInput });
              }}
              className="space-y-4"
            >
              <div>
                <label className="block text-xs text-slate-400 mb-1">Phone Name</label>
                <input
                  type="text"
                  value={deviceNameInput}
                  onChange={(e) => setDeviceNameInput(e.target.value)}
                  placeholder="My Phone"
                  className="w-full px-3.5 py-3 text-sm rounded-xl bg-[#0B1120] border border-[#22304A] text-white focus:outline-none focus:border-[#2B7FFF]"
                />
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1">
                  Desktop 6-Digit Access PIN
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={pinInput}
                  onChange={(e) => setPinInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="000000"
                  className="w-full px-3.5 py-3 text-center font-mono text-2xl tracking-[0.35em] rounded-xl bg-[#0B1120] border border-[#22304A] text-white focus:outline-none focus:border-[#2B7FFF]"
                />
              </div>

              {authError && <p className="text-xs text-red-400">{authError}</p>}

              <button
                type="submit"
                disabled={pairingBusy || pinInput.length !== 6}
                className="w-full min-h-[48px] rounded-xl bg-[#2B7FFF] text-white text-sm font-bold disabled:opacity-40"
              >
                {pairingBusy ? 'Connecting…' : 'Pair & Control Desktop'}
              </button>

              <button
                type="button"
                onClick={() => attemptPair({ sameLanAuto: true })}
                className="w-full min-h-[44px] rounded-xl border border-[#22304A] text-xs font-medium text-slate-300"
              >
                Auto-Connect via Same Wi-Fi / Hotspot
              </button>
            </form>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="slide-enter min-h-screen bg-[#0B1120] text-slate-100 flex flex-col max-w-md mx-auto border-x border-[#1E2A38]">
      {/* Compact Sticky Mobile Top App Bar (<= 56px) */}
      <header className="px-4 h-14 bg-[#141D2F]/95 backdrop-blur border-b border-[#22304A] flex items-center justify-between gap-3 sticky top-0 z-30">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-[#2B7FFF] text-white flex items-center justify-center shrink-0">
            <Laptop className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-white truncate">
              {desktopMeta.desktopName}
            </p>
            <p className="text-[11px] font-mono text-emerald-400 tabular-nums truncate">
              Connected · {desktopMeta.localIpv4}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onExitMobileMode}
          className="px-3 py-1.5 text-xs font-medium rounded-lg border border-[#22304A] text-slate-300 whitespace-nowrap shrink-0"
        >
          Desktop View
        </button>
      </header>

      {actionFeedback && (
        <div className="px-4 py-2 bg-[#142544] border-b border-[#2B7FFF]/40 text-xs text-blue-100 text-center">
          {actionFeedback}
        </div>
      )}

      {/* Stretch Content Workspace */}
      <main className="flex-1 p-4 space-y-4 overflow-y-auto">
        {activeTab === 'trackpad' && (
          <div className="space-y-3">
            <div
              onPointerDown={handleTrackpadPointerDown}
              onPointerMove={handleTrackpadPointerMove}
              onPointerUp={handleTrackpadPointerUp}
              className="relative w-full aspect-[4/3] rounded-2xl bg-[#141D2F] border border-[#22304A] overflow-hidden touch-none select-none flex items-center justify-center"
            >
              {screenFrameUrl ? (
                <img
                  src={screenFrameUrl}
                  alt="Desktop live screen"
                  className="w-full h-full object-contain pointer-events-none"
                />
              ) : (
                <div className="text-center px-6 space-y-1.5 pointer-events-none">
                  <MousePointerClick className="w-7 h-7 text-[#60A5FA] mx-auto" />
                  <p className="text-sm font-medium text-white">Precision Trackpad</p>
                  <p className="text-xs text-slate-400">
                    Glide finger to control desktop pointer · Tap to click
                  </p>
                </div>
              )}
            </div>

            <div className="grid grid-cols-4 gap-2">
              <button
                type="button"
                onClick={() =>
                  sendCommand({ kind: 'cursor_click', xNorm: 0.5, yNorm: 0.5, button: 'left' })
                }
                className="min-h-[48px] rounded-xl bg-[#141D2F] border border-[#22304A] text-xs font-semibold text-white active:bg-[#1B253B]"
              >
                Left Click
              </button>
              <button
                type="button"
                onClick={() =>
                  sendCommand({ kind: 'cursor_click', xNorm: 0.5, yNorm: 0.5, button: 'right' })
                }
                className="min-h-[48px] rounded-xl bg-[#141D2F] border border-[#22304A] text-xs font-semibold text-white active:bg-[#1B253B]"
              >
                Right Click
              </button>
              <button
                type="button"
                onClick={() => sendCommand({ kind: 'scroll', deltaY: -280 })}
                className="min-h-[48px] rounded-xl bg-[#141D2F] border border-[#22304A] flex items-center justify-center text-white active:bg-[#1B253B]"
                aria-label="Scroll desktop up"
              >
                <ArrowUp className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => sendCommand({ kind: 'scroll', deltaY: 280 })}
                className="min-h-[48px] rounded-xl bg-[#141D2F] border border-[#22304A] flex items-center justify-center text-white active:bg-[#1B253B]"
                aria-label="Scroll desktop down"
              >
                <ArrowDown className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!textToType.trim()) return;
                sendCommand({ kind: 'key_text', text: textToType });
                setTextToType('');
                showNotice('Typed on desktop');
              }}
              className="flex items-center gap-2"
            >
              <input
                type="text"
                value={textToType}
                onChange={(e) => setTextToType(e.target.value)}
                placeholder="Type text onto desktop…"
                className="flex-1 min-h-[44px] px-3.5 text-sm rounded-xl bg-[#141D2F] border border-[#22304A] text-white focus:outline-none focus:border-[#2B7FFF]"
              />
              <button
                type="submit"
                className="min-h-[44px] px-4 rounded-xl bg-[#2B7FFF] text-white text-xs font-bold flex items-center gap-1.5 shrink-0"
              >
                <Send className="w-3.5 h-3.5" />
                Send
              </button>
            </form>

            <div className="grid grid-cols-5 gap-1.5">
              {(
                [
                  ['BACKSPACE', 'Bksp'],
                  ['SPACE', 'Space'],
                  ['TAB', 'Tab'],
                  ['ENTER', 'Enter'],
                  ['ESCAPE', 'Esc'],
                ] as [SpecialKeyName, string][]
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => sendCommand({ kind: 'special_key', key })}
                  className="min-h-[40px] rounded-xl bg-[#141D2F] border border-[#22304A] text-[11px] font-medium text-slate-200 active:bg-[#1B253B]"
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        )}

        {activeTab === 'control' && (
          <div className="space-y-4">
            <section className="bg-[#141D2F] border border-[#22304A] rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-semibold text-slate-300">
                  Switch Desktop Slide
                </h2>
                <span className="text-[11px] font-mono text-[#60A5FA]">
                  {syncedState.activeRoute}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    { id: 'speed', label: 'Speed Monitor' },
                    { id: 'network', label: 'Network Info' },
                    { id: 'mobile-control', label: 'Mobile Bridge' },
                    { id: 'history', label: 'Speed History' },
                    { id: 'remote', label: 'Remote Hub' },
                    { id: 'host', label: 'Host Mode' },
                    { id: 'account', label: 'Account' },
                  ] as const
                ).map((tab) => {
                  const active = syncedState.activeRoute === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => {
                        sendCommand({ kind: 'switch_tab', tab: tab.id });
                        showNotice(`Switched desktop to ${tab.label}`);
                      }}
                      className={`min-h-[44px] px-3 rounded-xl text-xs font-semibold text-left border transition-colors ${
                        active
                          ? 'wl-btn-primary border-[#2B7FFF]'
                          : 'bg-[#0B1120] border-[#22304A] text-slate-200'
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Quick System & Volume Triggers */}
            <section className="bg-[#141D2F] border border-[#22304A] rounded-2xl p-4 space-y-2.5">
              <h2 className="text-xs font-semibold text-slate-300">Audio & System Actions</h2>
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => sendCommand({ kind: 'system_action', action: 'VOLUME_DOWN' })}
                  className="min-h-[44px] rounded-xl bg-[#0B1120] border border-[#22304A] text-xs font-medium text-white flex items-center justify-center gap-1"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  Vol -
                </button>
                <button
                  type="button"
                  onClick={() => sendCommand({ kind: 'system_action', action: 'VOLUME_MUTE' })}
                  className="min-h-[44px] rounded-xl bg-[#0B1120] border border-[#22304A] text-xs font-medium text-white flex items-center justify-center gap-1"
                >
                  <VolumeX className="w-3.5 h-3.5" />
                  Mute
                </button>
                <button
                  type="button"
                  onClick={() => sendCommand({ kind: 'system_action', action: 'VOLUME_UP' })}
                  className="min-h-[44px] rounded-xl bg-[#0B1120] border border-[#22304A] text-xs font-medium text-white flex items-center justify-center gap-1"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  Vol +
                </button>
              </div>
            </section>

            <section className="bg-[#141D2F] border border-[#22304A] rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-semibold text-slate-300">
                  Desktop Speed Test
                </h2>
                <Gauge className="w-4 h-4 text-[#60A5FA]" />
              </div>

              {syncedState.liveSpeedState && (
                <div className="grid grid-cols-3 gap-2 text-center bg-[#0B1120] border border-[#22304A] rounded-xl p-3">
                  <div>
                    <p className="text-[11px] text-slate-400">Download</p>
                    <p className="font-mono text-base font-bold text-white tabular-nums">
                      {syncedState.liveSpeedState.downloadMbps !== null
                        ? syncedState.liveSpeedState.downloadMbps.toFixed(1)
                        : '—'}
                    </p>
                    <p className="text-[10px] text-slate-500">Mbps</p>
                  </div>
                  <div>
                    <p className="text-[11px] text-slate-400">Upload</p>
                    <p className="font-mono text-base font-bold text-white tabular-nums">
                      {syncedState.liveSpeedState.uploadMbps !== null
                        ? syncedState.liveSpeedState.uploadMbps.toFixed(1)
                        : '—'}
                    </p>
                    <p className="text-[10px] text-slate-500">Mbps</p>
                  </div>
                  <div>
                    <p className="text-[11px] text-slate-400">Ping</p>
                    <p className="font-mono text-base font-bold text-white tabular-nums">
                      {syncedState.liveSpeedState.pingMs !== null
                        ? syncedState.liveSpeedState.pingMs.toFixed(0)
                        : '—'}
                    </p>
                    <p className="text-[10px] text-slate-500">ms</p>
                  </div>
                </div>
              )}

              <button
                type="button"
                onClick={() => {
                  sendCommand({ kind: 'run_speed_test' });
                  showNotice('Started speed test on desktop');
                }}
                className="w-full min-h-[48px] rounded-xl bg-[#2B7FFF] text-white text-xs font-bold"
              >
                Run Speed Test on Desktop
              </button>
            </section>

            <section className="bg-[#141D2F] border border-[#22304A] rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-semibold text-slate-300">
                  Push Link or Text to Desktop
                </h2>
                <ClipboardPaste className="w-4 h-4 text-slate-400" />
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={clipboardInput}
                  onChange={(e) => setClipboardInput(e.target.value)}
                  placeholder="Paste URL or snippet…"
                  className="flex-1 min-h-[44px] px-3 text-sm rounded-xl bg-[#0B1120] border border-[#22304A] text-white"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!clipboardInput.trim()) return;
                    sendCommand({ kind: 'clipboard_push', text: clipboardInput });
                    setClipboardInput('');
                    showNotice('Sent to desktop clipboard');
                  }}
                  className="min-h-[44px] px-4 rounded-xl bg-white text-slate-900 text-xs font-bold shrink-0"
                >
                  Push
                </button>
              </div>
            </section>
          </div>
        )}

        {activeTab === 'files' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-white">Desktop Shared Folder</p>
                <p className="text-[11px] font-mono text-slate-400 truncate">/{filesPath}</p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {filesPath && (
                  <button
                    type="button"
                    onClick={() => {
                      const parts = filesPath.split('/').filter(Boolean);
                      parts.pop();
                      loadFiles(parts.join('/'));
                    }}
                    className="min-h-[44px] px-3 rounded-xl border border-[#22304A] text-xs text-slate-200"
                  >
                    Up
                  </button>
                )}
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  className="hidden"
                  onChange={(e) => handleUploadFromPhone(e.target.files)}
                />
                <button
                  type="button"
                  onClick={() => setShowMobileFolderInput((v) => !v)}
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-[#22304A] text-slate-200"
                  aria-label="New desktop folder"
                >
                  <FolderPlus className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="min-h-[44px] px-3 rounded-xl bg-[#2B7FFF] text-white text-xs font-bold inline-flex items-center gap-1.5"
                >
                  <Upload className="w-3.5 h-3.5" />
                  Send File
                </button>
              </div>
            </div>

            {showMobileFolderInput && (
              <form onSubmit={handleCreateMobileFolder} className="flex items-center gap-2">
                <input
                  type="text"
                  value={newFolderDraft}
                  onChange={(e) => setNewFolderDraft(e.target.value)}
                  placeholder="New folder name…"
                  className="flex-1 min-h-[44px] px-3 text-sm rounded-xl bg-[#141D2F] border border-[#22304A] text-white"
                />
                <button
                  type="submit"
                  className="min-h-[44px] px-4 rounded-xl bg-[#2B7FFF] text-white text-xs font-bold shrink-0"
                >
                  Create
                </button>
              </form>
            )}

            {filesBusy ? (
              <p className="text-xs text-slate-400 py-8 text-center">Loading files…</p>
            ) : files.length === 0 ? (
              <p className="text-xs text-slate-400 py-8 text-center">
                No files in this directory yet.
              </p>
            ) : (
              <div className="bg-[#141D2F] border border-[#22304A] rounded-2xl divide-y divide-[#22304A]">
                {files.map((entry) => (
                  <div
                    key={entry.relativePath}
                    className="p-3.5 flex items-center justify-between gap-2"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        if (entry.isDirectory) loadFiles(entry.relativePath);
                      }}
                      className="flex items-center gap-2.5 min-w-0 text-left flex-1 min-h-[44px]"
                    >
                      <FolderOpen className="w-4 h-4 text-[#60A5FA] shrink-0" />
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-white truncate">{entry.name}</p>
                        <p className="text-[11px] font-mono text-slate-400 tabular-nums">
                          {entry.isDirectory ? 'Folder' : formatBytes(entry.sizeBytes)}
                        </p>
                      </div>
                    </button>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {!entry.isDirectory && (
                        <a
                          href={`/api/files/download?path=${encodeURIComponent(entry.relativePath)}`}
                          download={entry.name}
                          className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-[#22304A] text-slate-200 hover:bg-[#1B253B]"
                          aria-label={`Download ${entry.name}`}
                        >
                          <Download className="w-4 h-4" />
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => handleDeleteMobileFile(entry.relativePath, entry.name)}
                        className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-[#22304A] text-slate-400 hover:text-red-400"
                        aria-label={`Delete ${entry.name}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {activeTab === 'device' && (
          <div className="space-y-4">
            <section className="bg-[#141D2F] border border-[#22304A] rounded-2xl p-4 space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Paired Desktop</span>
                <span className="font-semibold text-white">{desktopMeta.desktopName}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Desktop LAN IP</span>
                <span className="font-mono text-white tabular-nums">{desktopMeta.localIpv4}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Controller Name</span>
                <span className="font-medium text-white">{deviceNameInput}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Same-Wi-Fi Auto-Link</span>
                <span className="text-emerald-400 font-medium">Persistent Token Active</span>
              </div>
            </section>

            <button
              type="button"
              onClick={handleUnpair}
              className="w-full min-h-[48px] rounded-xl border border-red-800 text-red-400 text-xs font-semibold flex items-center justify-center gap-2"
            >
              <Unplug className="w-4 h-4" />
              Unpair This Mobile Device
            </button>
          </div>
        )}
      </main>

      {/* Bottom Mobile Thumb Navigation */}
      <nav className="grid grid-cols-4 h-16 bg-[#141D2F]/95 backdrop-blur border-t border-[#22304A] sticky bottom-0 z-30">
        {(
          [
            { id: 'trackpad', label: 'Trackpad', icon: Monitor },
            { id: 'control', label: 'Control', icon: Gauge },
            { id: 'files', label: 'Files', icon: FolderOpen },
            { id: 'device', label: 'Device', icon: Smartphone },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`flex flex-col items-center justify-center gap-1 text-[10px] font-medium tracking-tight ${
                active ? 'text-[#60A5FA]' : 'text-slate-400'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
