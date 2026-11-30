import {
  AlertTriangle,
  ArrowLeft,
  Bell,
  Camera,
  Delete,
  Headphones,
  Home,
  Keyboard,
  Laptop,
  Layers,
  Lock,
  Maximize2,
  Monitor,
  MousePointer,
  PhoneOff,
  Power,
  QrCode,
  RefreshCw,
  Send,
  ShieldAlert,
  Smartphone,
  Touchpad,
  Volume2,
  VolumeX,
  Wifi,
  Zap,
} from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import type {
  AudioSourceMode,
  DiscoveredPeer,
  RemoteAudioState,
  RemoteConnectionState,
  SystemActionType,
  TouchControlMode,
} from '../types';
import type { SlotVideoDimensions } from '../utils/h264Decoder';

interface ScreenControlSurfaceProps {
  slotIndex: number;
  slotState: RemoteConnectionState;
  screenFrame: string | null;
  videoDimensions?: SlotVideoDimensions;
  onRegisterCanvas?: (slotIndex: number, canvas: HTMLCanvasElement) => void;
  onUnregisterCanvas?: (slotIndex: number, canvas: HTMLCanvasElement) => void;
  onCaptureScreenshot?: (slotIndex: number) => string | null;
  touchMode: TouchControlMode;
  discoveredPeers: DiscoveredPeer[];
  lanScanning: boolean;
  compact?: boolean;
  onFocusSingleScreen?: (slotIndex: number) => void;
  onAutoConnectSlot: (slotIndex: number) => void;
  onConnectPeer: (peer: DiscoveredPeer, slotIndex: number) => void;
  onOpenQrForSlot: (slotIndex: number) => void;
  onSubmitPin: (pin: string, slotIndex: number) => void;
  onDisconnect: (slotIndex: number) => void;
  onSendInput: (payload: Record<string, unknown>, slotIndex: number) => void;
  onRequestStream?: (slotIndex: number, preferFastUiMirror?: boolean) => void;
  onSendSystemAction: (action: SystemActionType, slotIndex: number) => void;
  onOpenFullscreen?: (slotIndex: number) => void;
  onToggleTouchMode?: (mode: TouchControlMode) => void;
  audioState?: RemoteAudioState;
  onToggleAudio?: (enabled: boolean, source: AudioSourceMode) => void;
}

export function computeContainedVideoBox(
  containerW: number,
  containerH: number,
  videoW: number,
  videoH: number
): { left: number; top: number; width: number; height: number } {
  if (containerW <= 0 || containerH <= 0) {
    return { left: 0, top: 0, width: 1, height: 1 };
  }
  if (videoW <= 0 || videoH <= 0) {
    return { left: 0, top: 0, width: containerW, height: containerH };
  }
  const scale = Math.min(containerW / videoW, containerH / videoH);
  const width = videoW * scale;
  const height = videoH * scale;
  return {
    left: (containerW - width) / 2,
    top: (containerH - height) / 2,
    width,
    height,
  };
}

export function ScreenControlSurface({
  slotIndex,
  slotState,
  screenFrame,
  videoDimensions,
  onRegisterCanvas,
  onUnregisterCanvas,
  onCaptureScreenshot,
  touchMode,
  discoveredPeers,
  lanScanning,
  compact = false,
  onFocusSingleScreen,
  onAutoConnectSlot,
  onConnectPeer,
  onOpenQrForSlot,
  onSubmitPin,
  onDisconnect,
  onSendInput,
  onRequestStream,
  onSendSystemAction,
  onOpenFullscreen,
  onToggleTouchMode,
  audioState,
  onToggleAudio,
}: ScreenControlSurfaceProps) {
  const [pinDraft, setPinDraft] = useState('');
  const [textDraft, setTextDraft] = useState('');
  const [showCompactKeyboard, setShowCompactKeyboard] = useState(false);
  const [cursorNorm, setCursorNorm] = useState<{ x: number; y: number }>({ x: 0.5, y: 0.5 });
  const [ripple, setRipple] = useState<{ x: number; y: number; key: number } | null>(null);
  const [lastDispatch, setLastDispatch] = useState<string | null>(null);
  const [surfaceSize, setSurfaceSize] = useState<{ w: number; h: number }>({ w: 0, h: 0 });

  const surfaceRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const dragStartRef = useRef<{ x: number; y: number; ts: number } | null>(null);
  const lastMoveSentRef = useRef<number>(0);

  const isConnected = slotState.status === 'CONNECTED';
  const hasLiveCanvasFrame = Boolean(videoDimensions?.hasFrame);
  const hasVisualFrame = hasLiveCanvasFrame || Boolean(screenFrame);

  const streamW =
    videoDimensions && videoDimensions.width > 0
      ? videoDimensions.width
      : isConnected
      ? slotState.metrics.streamWidth
      : 0;
  const streamH =
    videoDimensions && videoDimensions.height > 0
      ? videoDimensions.height
      : isConnected
      ? slotState.metrics.streamHeight
      : 0;

  useEffect(() => {
    const el = surfaceRef.current;
    if (!el) return;
    const syncSize = () => {
      const r = el.getBoundingClientRect();
      setSurfaceSize({ w: r.width, h: r.height });
    };
    syncSize();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(syncSize);
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', syncSize);
    return () => window.removeEventListener('resize', syncSize);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!isConnected || !canvas || !onRegisterCanvas) return;
    onRegisterCanvas(slotIndex, canvas);
    return () => {
      onUnregisterCanvas?.(slotIndex, canvas);
    };
  }, [isConnected, onRegisterCanvas, onUnregisterCanvas, slotIndex]);

  const videoBox = useMemo(
    () => computeContainedVideoBox(surfaceSize.w, surfaceSize.h, streamW, streamH),
    [surfaceSize.h, surfaceSize.w, streamH, streamW]
  );

  const normalizePoint = (clientX: number, clientY: number) => {
    const rect = surfaceRef.current?.getBoundingClientRect();
    if (!rect) return { xNorm: 0.5, yNorm: 0.5 };
    const box = computeContainedVideoBox(rect.width, rect.height, streamW, streamH);
    const localX = clientX - rect.left - box.left;
    const localY = clientY - rect.top - box.top;
    return {
      xNorm: Math.max(0, Math.min(1, localX / Math.max(1, box.width))),
      yNorm: Math.max(0, Math.min(1, localY / Math.max(1, box.height))),
    };
  };

  const triggerRipple = (x: number, y: number) => {
    setRipple({ x, y, key: Date.now() });
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isConnected) return;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore unsupported capture
    }
    const { xNorm, yNorm } = normalizePoint(e.clientX, e.clientY);
    dragStartRef.current = { x: xNorm, y: yNorm, ts: Date.now() };
    if (touchMode === 'TRACKPAD_CURSOR') {
      setCursorNorm({ x: xNorm, y: yNorm });
      onSendInput(
        {
          type: 'input_move',
          xNorm,
          yNorm,
          buttonsMask: e.button === 2 ? 2 : 1,
        },
        slotIndex
      );
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isConnected || touchMode !== 'TRACKPAD_CURSOR') return;
    const { xNorm, yNorm } = normalizePoint(e.clientX, e.clientY);
    setCursorNorm({ x: xNorm, y: yNorm });
    const now = performance.now();
    if (now - lastMoveSentRef.current >= 20) {
      lastMoveSentRef.current = now;
      const buttonsMask = (e.buttons & 1) !== 0 ? 1 : (e.buttons & 2) !== 0 ? 2 : 0;
      onSendInput({ type: 'input_move', xNorm, yNorm, buttonsMask }, slotIndex);
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isConnected) return;
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore
    }
    const { xNorm, yNorm } = normalizePoint(e.clientX, e.clientY);
    const start = dragStartRef.current;
    dragStartRef.current = null;

    if (start) {
      const dist = Math.hypot(xNorm - start.x, yNorm - start.y);
      const durationMs = Math.max(40, Date.now() - start.ts);
      if (dist > 0.025) {
        onSendInput(
          {
            type: 'input_drag',
            startXNorm: start.x,
            startYNorm: start.y,
            endXNorm: xNorm,
            endYNorm: yNorm,
            durationMs,
          },
          slotIndex
        );
        setLastDispatch(`Swipe (${start.x.toFixed(2)}, ${start.y.toFixed(2)})`);
        triggerRipple(xNorm, yNorm);
        return;
      }
    }

    const tapX = touchMode === 'TRACKPAD_CURSOR' ? cursorNorm.x : xNorm;
    const tapY = touchMode === 'TRACKPAD_CURSOR' ? cursorNorm.y : yNorm;
    triggerRipple(tapX, tapY);
    onSendInput(
      {
        type: 'input_tap',
        xNorm: tapX,
        yNorm: tapY,
        button: e.button === 2 ? 2 : 1,
        longPress: start ? Date.now() - start.ts > 550 : false,
      },
      slotIndex
    );
    setLastDispatch(`Tap (${tapX.toFixed(2)}, ${tapY.toFixed(2)})`);
  };

  const handlePointerCancel = () => {
    dragStartRef.current = null;
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (!isConnected) return;
    const { xNorm, yNorm } = normalizePoint(e.clientX, e.clientY);
    const clampNorm = (v: number) => Math.max(-1, Math.min(1, v));
    onSendInput(
      {
        type: 'input_scroll',
        xNorm,
        yNorm,
        deltaXNorm: clampNorm(-e.deltaX / 300),
        deltaYNorm: clampNorm(-e.deltaY / 300),
      },
      slotIndex
    );
    setLastDispatch(`Scroll (${Math.round(e.deltaY)})`);
  };

  const handleSendText = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isConnected || !textDraft) return;
    onSendInput({ type: 'input_text', text: textDraft }, slotIndex);
    setLastDispatch(`Text "${textDraft.slice(0, 18)}"`);
    setTextDraft('');
  };

  const handleScreenshot = () => {
    if (slotState.status !== 'CONNECTED') return;
    const dataUrl = onCaptureScreenshot?.(slotIndex) || screenFrame;
    if (!dataUrl) return;
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `wifilink-screen-${slotIndex + 1}-${slotState.metrics.peerName.replace(/\s+/g, '-').toLowerCase()}.jpg`;
    a.click();
  };

  const statusColorClass =
    slotState.status === 'CONNECTED'
      ? 'bg-emerald-400'
      : slotState.status === 'CONNECTING' ||
        slotState.status === 'AWAITING_APPROVAL' ||
        slotState.status === 'PAIRING_REQUIRED'
      ? 'bg-amber-400 animate-pulse'
      : slotState.status === 'ERROR'
      ? 'bg-red-400'
      : 'bg-slate-400';

  const pointerAccessBlocked =
    isConnected &&
    (!slotState.metrics.remoteInputReady ||
      Boolean(
        slotState.metrics.controlSupport &&
          /PROTECTED|RESTRICTED|UNSUPPORTED/i.test(slotState.metrics.controlSupport)
      ));

  return (
    <section className="wl-pane h-full min-h-0 overflow-hidden flex flex-col">
      {/* Screen Card Header */}
      <div className={`wl-pane-header flex-wrap ${compact ? '!py-1.5 !px-3' : ''}`}>
        <div className="flex items-center gap-2.5 min-w-0">
          <span
            className={`px-2 py-0.5 rounded-md text-[11px] font-mono font-semibold border ${
              isConnected
                ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                : 'border-slate-200 dark:border-[#22304A] bg-slate-100 dark:bg-[#0B1120] text-slate-600 dark:text-slate-300'
            }`}
          >
            <span className={`inline-block w-1.5 h-1.5 rounded-full mr-1.5 align-middle ${statusColorClass}`} />
            Device {slotIndex + 1}
          </span>
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white truncate">
              {slotState.status === 'CONNECTED'
                ? slotState.metrics.peerName
                : slotState.status === 'CONNECTING'
                ? `Connecting: ${slotState.peerName}`
                : slotState.status === 'PAIRING_REQUIRED'
                ? `PIN Required: ${slotState.peerName}`
                : slotState.status === 'AWAITING_APPROVAL'
                ? `Approval: ${slotState.peerName}`
                : 'Ready to Connect'}
            </h3>
            {slotState.status === 'CONNECTED' && (
              <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums truncate">
                {slotState.metrics.host}:{slotState.metrics.port} · RTT {slotState.metrics.rttMs} ms ·{' '}
                {slotState.metrics.fps} fps
                {streamW > 0 && streamH > 0 ? ` · ${streamW}×${streamH}` : ''}
                {slotState.metrics.batteryPercent !== null
                  ? ` · ${slotState.metrics.batteryPercent}%`
                  : ''}
              </p>
            )}
          </div>

          {/* Access / Permission Indicator */}
          {isConnected && (
            <span
              className={`hidden md:inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium border ${
                pointerAccessBlocked
                  ? 'border-amber-500/40 bg-amber-500/10 text-amber-500'
                  : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-500'
              }`}
              title={
                slotState.metrics.controlNote ||
                (slotState.metrics.remoteInputReady
                  ? 'Remote pointer & accessibility injection active'
                  : 'Accessibility permission required on target device for remote pointer clicks')
              }
            >
              {pointerAccessBlocked ? (
                <>
                  <AlertTriangle className="w-3 h-3 shrink-0" />
                  <span>
                    {!slotState.metrics.remoteInputReady ? 'Pointer Access Off' : 'Protected Window'}
                  </span>
                </>
              ) : (
                <span>Pointer Ready</span>
              )}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {!compact && isConnected && onToggleTouchMode && (
            <div className="hidden sm:flex items-center gap-1 mr-1">
              <button
                type="button"
                onClick={() => onToggleTouchMode('DIRECT_TOUCH')}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border ${
                  touchMode === 'DIRECT_TOUCH'
                    ? 'wl-btn-primary border-transparent'
                    : 'wl-btn-icon'
                }`}
              >
                <MousePointer className="w-3.5 h-3.5" />
                Touch
              </button>
              <button
                type="button"
                onClick={() => onToggleTouchMode('TRACKPAD_CURSOR')}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border ${
                  touchMode === 'TRACKPAD_CURSOR'
                    ? 'wl-btn-primary border-transparent'
                    : 'wl-btn-icon'
                }`}
              >
                <Touchpad className="w-3.5 h-3.5" />
                Trackpad
              </button>
            </div>
          )}

          {!compact && isConnected && onToggleAudio && audioState && (
            <button
              type="button"
              onClick={() => onToggleAudio(!audioState.enabled, audioState.source)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border ${
                audioState.enabled ? 'wl-btn-primary border-transparent' : 'wl-btn-icon'
              }`}
              title="Toggle remote device audio"
            >
              <Headphones className="w-3.5 h-3.5" />
              {audioState.enabled ? 'Audio On' : 'Audio'}
            </button>
          )}

          {isConnected && onRequestStream && (
            <>
              <button
                type="button"
                onClick={() => onRequestStream(slotIndex, false)}
                className="p-1.5 rounded-lg wl-btn-icon"
                title="Refresh video keyframe"
                aria-label="Refresh video keyframe"
              >
                <RefreshCw className="w-3.5 h-3.5 text-[#38BDF8]" />
              </button>
              {!compact && (
                <button
                  type="button"
                  onClick={() => onRequestStream(slotIndex, true)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg wl-btn-icon"
                  title="Request high-FPS Accessibility Fast UI Mirror"
                >
                  <Zap className="w-3.5 h-3.5 text-amber-400" />
                  Fast Mirror
                </button>
              )}
            </>
          )}

          {isConnected && hasVisualFrame && (
            <button
              type="button"
              onClick={handleScreenshot}
              className="p-1.5 rounded-lg wl-btn-icon"
              title="Save screenshot"
              aria-label="Save screenshot"
            >
              <Camera className="w-3.5 h-3.5 text-[#38BDF8]" />
            </button>
          )}

          {compact && onFocusSingleScreen && (
            <button
              type="button"
              onClick={() => onFocusSingleScreen(slotIndex)}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-lg wl-btn-contrast"
              title="Open this device in 1-Screen view"
            >
              <Maximize2 className="w-3 h-3" />
              Focus
            </button>
          )}

          {!compact && isConnected && onOpenFullscreen && (
            <button
              type="button"
              onClick={() => onOpenFullscreen(slotIndex)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg wl-btn-icon"
              title="Open full window viewer"
            >
              <Maximize2 className="w-3.5 h-3.5" />
              Full Window
            </button>
          )}

          {slotState.status !== 'IDLE' && (
            <button
              type="button"
              onClick={() => onDisconnect(slotIndex)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg bg-red-600/90 hover:bg-red-600 text-white whitespace-nowrap shrink-0"
              title="Disconnect device"
            >
              <PhoneOff className="w-3.5 h-3.5" />
              {!compact && <span>Disconnect</span>}
            </button>
          )}
        </div>
      </div>

      {/* Live Interactive Screen Viewport */}
      <div className={`${compact ? 'p-2' : 'p-2.5 sm:p-3'} bg-[#070D1B] flex-1 min-h-0 flex flex-col justify-center`}>
        <div
          ref={surfaceRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerCancel}
          onWheel={handleWheel}
          onContextMenu={(e) => e.preventDefault()}
          className={`relative w-full h-full min-h-0 rounded-xl border border-[#1E2E4A] bg-[#0B1325] flex items-center justify-center overflow-hidden select-none touch-none ${
            isConnected ? 'cursor-crosshair' : ''
          }`}
        >
          {/* Direct zero-copy GPU <canvas> renderer */}
          {isConnected && (
            <canvas
              ref={canvasRef}
              data-wl-slot-canvas="true"
              className={`w-full h-full object-contain pointer-events-none ${
                hasLiveCanvasFrame ? 'block' : 'hidden'
              }`}
            />
          )}

          {isConnected ? (
            hasLiveCanvasFrame ? null : screenFrame ? (
              <img
                src={screenFrame}
                alt={`${slotState.metrics.peerName} live screen`}
                className="w-full h-full object-contain pointer-events-none"
                draggable={false}
              />
            ) : (
              <div className="text-center px-5 space-y-2.5">
                <div className="w-11 h-11 rounded-2xl mx-auto bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400 pointer-events-none">
                  <Monitor className="w-5 h-5" />
                </div>
                <p className="text-sm font-semibold text-white pointer-events-none">
                  {slotState.metrics.isScreenReceiving
                    ? 'Awaiting Video Keyframe…'
                    : 'Screen Share Permission Needed on Phone'}
                </p>
                <p className="text-xs text-slate-400 max-w-sm mx-auto pointer-events-none">
                  {slotState.metrics.isScreenReceiving
                    ? `Tap, swipe, or scroll here to control ${slotState.metrics.peerName}.`
                    : `Accept screen capture on ${slotState.metrics.peerName} or use Fast Mirror via Accessibility.`}
                </p>
                {!slotState.metrics.remoteInputReady && (
                  <p className="inline-flex items-center gap-1.5 text-[11px] text-amber-400 bg-amber-500/10 border border-amber-500/30 rounded-lg px-2.5 py-1 pointer-events-none">
                    <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                    Enable WiFiLink Accessibility Service on Android for touch &amp; pointer control.
                  </p>
                )}
                {onRequestStream && (
                  <div
                    className="flex flex-wrap items-center justify-center gap-2 pt-1"
                    onPointerDown={(e) => e.stopPropagation()}
                    onPointerUp={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      onClick={() => onRequestStream(slotIndex, false)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg wl-btn-primary"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      Request Screen
                    </button>
                    <button
                      type="button"
                      onClick={() => onRequestStream(slotIndex, true)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-[#22304A] bg-[#141D2F] text-slate-200 hover:bg-[#1B263B]"
                    >
                      <Zap className="w-3.5 h-3.5 text-amber-400" />
                      Fast Mirror
                    </button>
                  </div>
                )}
                {lastDispatch && (
                  <p className="font-mono text-[11px] text-[#60A5FA] tabular-nums pointer-events-none">
                    Sent: {lastDispatch}
                  </p>
                )}
              </div>
            )
          ) : slotState.status === 'PAIRING_REQUIRED' ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!/^\d{6}$/.test(pinDraft.trim())) return;
                onSubmitPin(pinDraft.trim(), slotIndex);
                setPinDraft('');
              }}
              className="w-full max-w-xs px-4 py-5 text-center space-y-3"
            >
              <p className="text-sm font-semibold text-white">
                Enter 6-Digit PIN for {slotState.peerName}
              </p>
              <p className="text-[11px] font-mono text-slate-400">
                {slotState.host}:{slotState.port}
              </p>
              <input
                type="text"
                value={pinDraft}
                onChange={(e) => setPinDraft(e.target.value)}
                placeholder="000000"
                maxLength={6}
                required
                className="w-full text-center tracking-widest px-3 py-2 text-sm font-mono rounded-lg border border-[#22304A] bg-[#070D1B] text-white focus:outline-none focus:ring-2 focus:ring-[#2B7FFF]"
              />
              <div className="flex items-center justify-center gap-2">
                <button
                  type="submit"
                  className="px-4 py-1.5 text-xs font-semibold rounded-lg wl-btn-primary"
                >
                  Authenticate
                </button>
                <button
                  type="button"
                  onClick={() => onDisconnect(slotIndex)}
                  className="px-3 py-1.5 text-xs font-semibold rounded-lg wl-btn-secondary"
                >
                  Cancel
                </button>
              </div>
            </form>
          ) : slotState.status === 'CONNECTING' ||
            slotState.status === 'AWAITING_APPROVAL' ||
            slotState.status === 'RECONNECTING' ? (
            <div className="text-center px-5 space-y-3">
              <div className="w-10 h-10 rounded-full border-2 border-[#38BDF8] border-t-transparent animate-spin mx-auto" />
              <p className="text-sm font-semibold text-white">
                {slotState.status === 'CONNECTING' && `Connecting to ${slotState.peerName}…`}
                {slotState.status === 'AWAITING_APPROVAL' &&
                  `Accept prompt on ${slotState.peerName}…`}
                {slotState.status === 'RECONNECTING' && `Reconnecting ${slotState.peerName}…`}
              </p>
              <button
                type="button"
                onClick={() => onDisconnect(slotIndex)}
                className="px-3.5 py-1.5 text-xs font-semibold rounded-lg wl-btn-secondary"
              >
                Cancel
              </button>
            </div>
          ) : slotState.status === 'ERROR' ? (
            <div className="text-center px-5 space-y-3 max-w-sm">
              <p className="text-xs font-medium text-red-400 leading-relaxed">
                {slotState.message}
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => onAutoConnectSlot(slotIndex)}
                  className="px-3.5 py-1.5 text-xs font-semibold rounded-lg wl-btn-primary"
                >
                  Tap to Retry
                </button>
                <button
                  type="button"
                  onClick={() => onOpenQrForSlot(slotIndex)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-lg wl-btn-secondary"
                >
                  <QrCode className="w-3.5 h-3.5 text-[#38BDF8]" />
                  Pair QR
                </button>
              </div>
            </div>
          ) : (
            /* IDLE — 1-Tap Connect Screen Centerpiece */
            <div className={`w-full max-w-md ${compact ? 'px-3 py-2 space-y-2' : 'px-5 py-4 space-y-3.5'} text-center`}>
              <div className="space-y-1">
                <p className={`font-semibold text-white ${compact ? 'text-xs sm:text-sm' : 'text-base'}`}>
                  {compact ? `Screen ${slotIndex + 1} Ready` : 'Tap to Connect 1 Screen'}
                </p>
                <p className={`${compact ? 'text-[11px]' : 'text-xs'} text-slate-400`}>
                  Auto-connect same-Wi-Fi, Hotspot, or LAN device into Screen {slotIndex + 1}.
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  disabled={lanScanning}
                  onClick={() => onAutoConnectSlot(slotIndex)}
                  className={`inline-flex items-center gap-2 ${compact ? 'px-3 py-1.5' : 'px-4 py-2'} text-xs font-semibold rounded-xl wl-btn-primary disabled:opacity-50`}
                >
                  <Wifi className="w-3.5 h-3.5" />
                  Tap to Connect
                </button>
                <button
                  type="button"
                  onClick={() => onOpenQrForSlot(slotIndex)}
                  className={`inline-flex items-center gap-1.5 ${compact ? 'px-2.5 py-1.5' : 'px-3 py-2'} text-xs font-semibold rounded-xl border border-[#22304A] bg-[#141D2F] text-slate-200 hover:bg-[#1B263B]`}
                >
                  <QrCode className="w-3.5 h-3.5 text-[#38BDF8]" />
                  QR
                </button>
              </div>

              {discoveredPeers.length > 0 && (
                <div className="pt-1">
                  <p className="text-[11px] font-mono text-slate-400 mb-2">
                    Available Devices ({discoveredPeers.length}) — Tap to Assign:
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-1.5">
                    {discoveredPeers.slice(0, compact ? 3 : 6).map((peer) => (
                      <button
                        key={peer.peerId}
                        type="button"
                        onClick={() => onConnectPeer(peer, slotIndex)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-[#243B63] bg-[#0F1B33] text-slate-200 hover:border-[#2B7FFF] hover:bg-[#162749] transition-colors"
                      >
                        {peer.platform === 'DESKTOP' ? (
                          <Laptop className="w-3.5 h-3.5 text-[#38BDF8]" />
                        ) : (
                          <Smartphone className="w-3.5 h-3.5 text-[#38BDF8]" />
                        )}
                        <span className="truncate max-w-[120px]">{peer.deviceName}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Exact object-contain aligned Pointer / Ripple Overlay Box */}
          {isConnected && (
            <div
              className="pointer-events-none absolute"
              style={{
                left: `${videoBox.left}px`,
                top: `${videoBox.top}px`,
                width: `${videoBox.width}px`,
                height: `${videoBox.height}px`,
              }}
            >
              {touchMode === 'TRACKPAD_CURSOR' && (
                <div
                  className="pointer-events-none absolute w-3.5 h-3.5 -ml-1.5 -mt-1.5 rounded-full border-2 border-white bg-[#2B7FFF] shadow"
                  style={{ left: `${cursorNorm.x * 100}%`, top: `${cursorNorm.y * 100}%` }}
                />
              )}

              {ripple && (
                <span
                  key={ripple.key}
                  className="pointer-events-none absolute w-7 h-7 -ml-3.5 -mt-3.5 rounded-full border-2 border-[#38BDF8] opacity-80"
                  style={{ left: `${ripple.x * 100}%`, top: `${ripple.y * 100}%` }}
                />
              )}
            </div>
          )}
        </div>
      </div>

      {/* Inline Device Control Bar (Keyboard + System Actions) */}
      {isConnected && (
        <div className={`${compact ? 'px-2.5 py-1.5 space-y-1.5' : 'px-3.5 py-2 space-y-2'} shrink-0 border-t border-slate-200 dark:border-[#1E2E4A] bg-slate-50/70 dark:bg-[#0D1628]`}>
          {(!compact || showCompactKeyboard) && (
            <div className="flex flex-wrap items-center gap-2">
              <form onSubmit={handleSendText} className="flex items-center gap-1.5 flex-1 min-w-[180px]">
                <Keyboard className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <input
                  type="text"
                  value={textDraft}
                  onChange={(e) => setTextDraft(e.target.value)}
                  placeholder={`Type text to Device ${slotIndex + 1}...`}
                  className="flex-1 min-w-0 px-2.5 py-1 text-xs rounded-lg border border-slate-200 dark:border-[#22304A] bg-white dark:bg-[#070D1B] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#2B7FFF]"
                />
                <button
                  type="submit"
                  disabled={!textDraft}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded-lg wl-btn-primary disabled:opacity-40"
                >
                  <Send className="w-3 h-3" />
                  Send
                </button>
              </form>
              <button
                type="button"
                onClick={() => onSendInput({ type: 'input_key', keyCode: 67 }, slotIndex)}
                className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium rounded-lg wl-btn-icon"
              >
                <Delete className="w-3 h-3" />
                Bksp
              </button>
              <button
                type="button"
                onClick={() => onSendInput({ type: 'input_key', keyCode: 66 }, slotIndex)}
                className="px-2 py-1 text-xs font-medium rounded-lg wl-btn-icon"
              >
                Enter
              </button>
            </div>
          )}

          <div className="flex items-center justify-between gap-2 overflow-x-auto">
            <div className="flex items-center gap-1.5">
              {(compact
                ? ([
                    ['BACK', 'Back', ArrowLeft],
                    ['HOME', 'Home', Home],
                    ['RECENTS', 'Recents', Layers],
                    ['VOLUME_DOWN', 'Vol-', Volume2],
                    ['VOLUME_UP', 'Vol+', Volume2],
                  ] as const)
                : ([
                    ['BACK', 'Back', ArrowLeft],
                    ['HOME', 'Home', Home],
                    ['RECENTS', 'Recents', Layers],
                    ['NOTIFICATIONS', 'Shades', Bell],
                    ['VOLUME_DOWN', 'Vol -', Volume2],
                    ['VOLUME_UP', 'Vol +', Volume2],
                    ['VOLUME_MUTE', 'Mute', VolumeX],
                    ['LOCK_SCREEN', 'Lock', Lock],
                    ['POWER_DIALOG', 'Power', Power],
                  ] as const)
              ).map(([action, label, Icon]) => (
                <button
                  key={action}
                  type="button"
                  onClick={() => onSendSystemAction(action, slotIndex)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-lg wl-btn-icon whitespace-nowrap shrink-0"
                >
                  <Icon className="w-3 h-3" />
                  <span>{label}</span>
                </button>
              ))}
            </div>

            {compact && (
              <button
                type="button"
                onClick={() => setShowCompactKeyboard((v) => !v)}
                className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-lg whitespace-nowrap shrink-0 ${
                  showCompactKeyboard ? 'wl-btn-primary' : 'wl-btn-icon'
                }`}
                title="Toggle text input"
              >
                <Keyboard className="w-3 h-3" />
                Type
              </button>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
