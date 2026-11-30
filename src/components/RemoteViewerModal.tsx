import {
  AlertTriangle,
  ArrowLeft,
  Bell,
  Camera,
  Delete,
  Headphones,
  Home,
  Keyboard,
  Layers,
  Lock,
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  MousePointer,
  PhoneOff,
  Power,
  RefreshCw,
  Send,
  ShieldAlert,
  Touchpad,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import type {
  AudioSourceMode,
  MicStreamState,
  RemoteAudioState,
  SessionMetrics,
  SystemActionType,
  TouchControlMode,
} from '../types';
import type { SlotVideoDimensions } from '../utils/h264Decoder';
import { computeContainedVideoBox } from './ScreenControlSurface';

interface RemoteViewerModalProps {
  slotIndex: number;
  metrics: SessionMetrics;
  viewOnly: boolean;
  touchMode: TouchControlMode;
  latestScreenFrame: string | null;
  videoDimensions?: SlotVideoDimensions;
  onRegisterCanvas?: (slotIndex: number, canvas: HTMLCanvasElement) => void;
  onUnregisterCanvas?: (slotIndex: number, canvas: HTMLCanvasElement) => void;
  onCaptureScreenshot?: (slotIndex: number) => string | null;
  audioState: RemoteAudioState;
  micStream?: MicStreamState;
  onToggleTouchMode: (mode: TouchControlMode) => void;
  onToggleAudio: (enabled: boolean, source: AudioSourceMode) => void;
  onSetAudioMuted: (muted: boolean) => void;
  onStartMicStream?: (targetMode?: number) => void;
  onStopMicStream?: () => void;
  onToggleMicMuted?: () => void;
  onSendInput: (payload: Record<string, unknown>) => void;
  onRequestStreamControl?: (opts?: {
    requestKeyframe?: boolean;
    preferFastUiMirror?: boolean;
    requestHighFpsCapture?: boolean;
  }) => void;
  onSendSystemAction: (action: SystemActionType) => void;
  onDisconnect: () => void;
  onClose: () => void;
}

export function RemoteViewerModal({
  slotIndex,
  metrics,
  viewOnly,
  touchMode,
  latestScreenFrame,
  videoDimensions,
  onRegisterCanvas,
  onUnregisterCanvas,
  onCaptureScreenshot,
  audioState,
  micStream,
  onToggleTouchMode,
  onToggleAudio,
  onSetAudioMuted,
  onStartMicStream,
  onStopMicStream,
  onToggleMicMuted,
  onSendInput,
  onRequestStreamControl,
  onSendSystemAction,
  onDisconnect,
  onClose,
}: RemoteViewerModalProps) {
  const [textDraft, setTextDraft] = useState('');
  const [cursorNorm, setCursorNorm] = useState<{ x: number; y: number }>({ x: 0.5, y: 0.5 });
  const [ripple, setRipple] = useState<{ x: number; y: number; key: number } | null>(null);
  const [lastDispatch, setLastDispatch] = useState<string | null>(null);
  const [isBrowserFullscreen, setIsBrowserFullscreen] = useState(Boolean(document.fullscreenElement));
  const [surfaceSize, setSurfaceSize] = useState<{ w: number; h: number }>({ w: 0, h: 0 });

  const modalRootRef = useRef<HTMLDivElement>(null);
  const surfaceRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const dragStartRef = useRef<{ x: number; y: number; ts: number } | null>(null);
  const lastMoveSentRef = useRef<number>(0);

  const hasLiveCanvasFrame = Boolean(videoDimensions?.hasFrame);
  const hasVisualFrame = hasLiveCanvasFrame || Boolean(latestScreenFrame);
  const streamW =
    videoDimensions && videoDimensions.width > 0 ? videoDimensions.width : metrics.streamWidth;
  const streamH =
    videoDimensions && videoDimensions.height > 0 ? videoDimensions.height : metrics.streamHeight;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !document.fullscreenElement) {
        onClose();
      }
    };
    const onFsChange = () => {
      setIsBrowserFullscreen(Boolean(document.fullscreenElement));
    };
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('fullscreenchange', onFsChange);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('fullscreenchange', onFsChange);
    };
  }, [onClose]);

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
    if (!canvas || !onRegisterCanvas) return;
    onRegisterCanvas(slotIndex, canvas);
    return () => {
      onUnregisterCanvas?.(slotIndex, canvas);
    };
  }, [onRegisterCanvas, onUnregisterCanvas, slotIndex]);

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
    if (viewOnly) return;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    const { xNorm, yNorm } = normalizePoint(e.clientX, e.clientY);
    dragStartRef.current = { x: xNorm, y: yNorm, ts: Date.now() };
    if (touchMode === 'TRACKPAD_CURSOR') {
      setCursorNorm({ x: xNorm, y: yNorm });
      onSendInput({
        type: 'input_move',
        xNorm,
        yNorm,
        buttonsMask: e.button === 2 ? 2 : 1,
      });
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (viewOnly || touchMode !== 'TRACKPAD_CURSOR') return;
    const { xNorm, yNorm } = normalizePoint(e.clientX, e.clientY);
    setCursorNorm({ x: xNorm, y: yNorm });
    const now = performance.now();
    if (now - lastMoveSentRef.current >= 20) {
      lastMoveSentRef.current = now;
      const buttonsMask = (e.buttons & 1) !== 0 ? 1 : (e.buttons & 2) !== 0 ? 2 : 0;
      onSendInput({ type: 'input_move', xNorm, yNorm, buttonsMask });
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (viewOnly) return;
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
        onSendInput({
          type: 'input_drag',
          startXNorm: start.x,
          startYNorm: start.y,
          endXNorm: xNorm,
          endYNorm: yNorm,
          durationMs,
        });
        setLastDispatch(
          `input_drag (${start.x.toFixed(2)}, ${start.y.toFixed(2)}) → (${xNorm.toFixed(2)}, ${yNorm.toFixed(2)})`
        );
        triggerRipple(xNorm, yNorm);
        return;
      }
    }

    const tapX = touchMode === 'TRACKPAD_CURSOR' ? cursorNorm.x : xNorm;
    const tapY = touchMode === 'TRACKPAD_CURSOR' ? cursorNorm.y : yNorm;
    triggerRipple(tapX, tapY);
    onSendInput({
      type: 'input_tap',
      xNorm: tapX,
      yNorm: tapY,
      button: e.button === 2 ? 2 : 1,
      longPress: start ? Date.now() - start.ts > 550 : false,
    });
    setLastDispatch(`input_tap (${tapX.toFixed(3)}, ${tapY.toFixed(3)})`);
  };

  const handlePointerCancel = () => {
    dragStartRef.current = null;
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (viewOnly) return;
    const { xNorm, yNorm } = normalizePoint(e.clientX, e.clientY);
    const clampNorm = (v: number) => Math.max(-1, Math.min(1, v));
    onSendInput({
      type: 'input_scroll',
      xNorm,
      yNorm,
      deltaXNorm: clampNorm(-e.deltaX / 300),
      deltaYNorm: clampNorm(-e.deltaY / 300),
    });
    setLastDispatch(`input_scroll (dy ${Math.round(e.deltaY)})`);
  };

  const handleSendText = (e: React.FormEvent) => {
    e.preventDefault();
    if (!textDraft || viewOnly) return;
    onSendInput({ type: 'input_text', text: textDraft });
    setLastDispatch(`input_text "${textDraft.slice(0, 20)}"`);
    setTextDraft('');
  };

  const handleScreenshot = () => {
    const dataUrl = onCaptureScreenshot?.(slotIndex) || latestScreenFrame;
    if (!dataUrl) return;
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `wifilink-${metrics.peerName.replace(/\s+/g, '-').toLowerCase()}-${Date.now()}.jpg`;
    a.click();
  };

  const toggleBrowserFullscreen = async () => {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else if (modalRootRef.current?.requestFullscreen) {
        await modalRootRef.current.requestFullscreen();
      }
    } catch {
      // ignore if fullscreen denied by iframe policy
    }
  };

  const pointerAccessBlocked =
    !viewOnly &&
    (!metrics.remoteInputReady ||
      Boolean(
        metrics.controlSupport &&
          /PROTECTED|RESTRICTED|UNSUPPORTED/i.test(metrics.controlSupport)
      ));

  return (
    <div ref={modalRootRef} className="fixed inset-0 z-50 bg-[#0B1120] text-slate-100 flex flex-col">
      {/* Top Viewer Telemetry Bar */}
      <header className="px-4 sm:px-5 py-2.5 border-b border-[#22304A] bg-[#0D1424] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => {
              if (document.fullscreenElement) {
                document.exitFullscreen().catch(() => {});
              }
              onClose();
            }}
            className="p-2 rounded-lg border border-[#22304A] bg-[#0E1525] hover:bg-[#1B263B] text-slate-200"
            aria-label="Exit viewer"
          >
            <X className="w-4 h-4" />
          </button>
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-white truncate">
              {metrics.peerName} {viewOnly ? '(View Only)' : ''}
              {metrics.activeAppName ? ` · ${metrics.activeAppName}` : ''}
            </h2>
            <p className="text-xs font-mono text-slate-400 tabular-nums truncate">
              {metrics.host}:{metrics.port} · {metrics.tlsProtocol} · RTT {metrics.rttMs} ms ·{' '}
              {metrics.fps} fps · {metrics.bitrateKbps} kbps
              {streamW > 0 && streamH > 0 ? ` · ${streamW}×${streamH}` : ''}
              {metrics.batteryPercent !== null ? ` · Bat ${metrics.batteryPercent}%` : ''}
            </p>
          </div>

          {!viewOnly && (
            <span
              className={`hidden md:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-medium border ${
                pointerAccessBlocked
                  ? 'border-amber-500/40 bg-amber-500/10 text-amber-400'
                  : 'border-emerald-500/35 bg-emerald-500/10 text-emerald-400'
              }`}
              title={metrics.controlNote || undefined}
            >
              {pointerAccessBlocked ? (
                <>
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {!metrics.remoteInputReady
                      ? 'Pointer Access Off (Enable Accessibility on Phone)'
                      : metrics.controlNote || 'Protected Screen Blocks Input'}
                  </span>
                </>
              ) : (
                <span>Pointer Access Ready</span>
              )}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {onRequestStreamControl && (
            <>
              <button
                type="button"
                onClick={() => onRequestStreamControl({ requestKeyframe: true, requestHighFpsCapture: true })}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl border border-[#22304A] bg-[#141D2F] text-slate-200 hover:bg-[#1B263B] whitespace-nowrap shrink-0"
                title="Request keyframe / refresh screen stream"
              >
                <RefreshCw className="w-3.5 h-3.5 text-[#38BDF8]" />
                Refresh Stream
              </button>
              <button
                type="button"
                onClick={() =>
                  onRequestStreamControl({
                    requestKeyframe: true,
                    preferFastUiMirror: true,
                    requestHighFpsCapture: true,
                  })
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl border border-[#22304A] bg-[#141D2F] text-slate-200 hover:bg-[#1B263B] whitespace-nowrap shrink-0"
                title="Trigger Accessibility Fast UI Mirror"
              >
                <Zap className="w-3.5 h-3.5 text-amber-400" />
                Fast Mirror
              </button>
            </>
          )}

          <button
            type="button"
            disabled={!hasVisualFrame}
            onClick={handleScreenshot}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl border border-[#22304A] bg-[#141D2F] text-slate-200 hover:bg-[#1B263B] disabled:opacity-40 whitespace-nowrap shrink-0"
          >
            <Camera className="w-3.5 h-3.5 text-[#38BDF8]" />
            Screenshot
          </button>

          <button
            type="button"
            onClick={toggleBrowserFullscreen}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl border border-[#22304A] bg-[#141D2F] text-slate-200 hover:bg-[#1B263B] whitespace-nowrap shrink-0"
            title="Toggle OS fullscreen window"
          >
            {isBrowserFullscreen ? (
              <Minimize2 className="w-3.5 h-3.5 text-[#38BDF8]" />
            ) : (
              <Maximize2 className="w-3.5 h-3.5 text-[#38BDF8]" />
            )}
            {isBrowserFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
          </button>

          <button
            type="button"
            onClick={() => onToggleAudio(!audioState.enabled, audioState.source)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl border whitespace-nowrap shrink-0 ${
              audioState.enabled
                ? 'border-[#2B7FFF] bg-[#142544] text-[#60A5FA]'
                : 'border-[#22304A] bg-[#141D2F] text-slate-200 hover:bg-[#1B263B]'
            }`}
          >
            <Headphones className="w-3.5 h-3.5" />
            {audioState.enabled ? 'Audio On' : 'Audio Off'}
          </button>

          {audioState.enabled && (
            <button
              type="button"
              onClick={() => onSetAudioMuted(!audioState.muted)}
              className="p-2 rounded-lg border border-[#22304A] bg-[#0E1525] text-slate-200 hover:bg-[#1B263B]"
              aria-label="Mute remote audio"
            >
              {audioState.muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
            </button>
          )}

          {onStartMicStream && onStopMicStream && (
            <>
              <button
                type="button"
                onClick={() => (micStream?.active ? onStopMicStream() : onStartMicStream(0))}
                title={micStream?.error || 'Stream desktop microphone PCM to connected device'}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl border whitespace-nowrap shrink-0 ${
                  micStream?.active
                    ? 'border-emerald-500 bg-emerald-600/20 text-emerald-300'
                    : 'border-[#22304A] bg-[#141D2F] text-slate-200 hover:bg-[#1B263B]'
                }`}
              >
                {micStream?.active ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                {micStream?.active ? 'Stop Mic' : 'Send Mic'}
              </button>
              {micStream?.active && onToggleMicMuted && (
                <button
                  type="button"
                  onClick={onToggleMicMuted}
                  className="p-2 rounded-lg border border-[#22304A] bg-[#0E1525] text-slate-200 hover:bg-[#1B263B]"
                  aria-label="Mute desktop microphone"
                  title={micStream.muted ? 'Unmute desktop microphone' : 'Mute desktop microphone'}
                >
                  {micStream.muted ? (
                    <MicOff className="w-3.5 h-3.5 text-amber-400" />
                  ) : (
                    <Mic className="w-3.5 h-3.5 text-emerald-400" />
                  )}
                </button>
              )}
            </>
          )}

          {!viewOnly && (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => onToggleTouchMode('DIRECT_TOUCH')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl border whitespace-nowrap shrink-0 ${
                  touchMode === 'DIRECT_TOUCH'
                    ? 'wl-btn-primary border-transparent'
                    : 'border-[#22304A] bg-[#141D2F] text-slate-300 hover:bg-[#1B263B]'
                }`}
              >
                <MousePointer className="w-3.5 h-3.5" />
                Direct Touch
              </button>
              <button
                type="button"
                onClick={() => onToggleTouchMode('TRACKPAD_CURSOR')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl border whitespace-nowrap shrink-0 ${
                  touchMode === 'TRACKPAD_CURSOR'
                    ? 'wl-btn-primary border-transparent'
                    : 'border-[#22304A] bg-[#141D2F] text-slate-300 hover:bg-[#1B263B]'
                }`}
              >
                <Touchpad className="w-3.5 h-3.5" />
                Trackpad
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => {
              onDisconnect();
              onClose();
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl bg-red-600 text-white hover:bg-red-700 whitespace-nowrap shrink-0"
          >
            <PhoneOff className="w-3.5 h-3.5" />
            Disconnect
          </button>
        </div>
      </header>

      {/* Full-Window Interactive Screen / Touch Viewport */}
      <div className="flex-1 min-h-0 p-2 sm:p-3 flex items-center justify-center overflow-hidden">
        <div
          ref={surfaceRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerCancel}
          onWheel={handleWheel}
          onContextMenu={(e) => e.preventDefault()}
          className="relative w-full h-full rounded-xl border border-[#22304A] bg-[#070D1B] flex items-center justify-center overflow-hidden cursor-crosshair select-none touch-none"
        >
          {/* Zero-copy GPU canvas */}
          <canvas
            ref={canvasRef}
            data-wl-slot-canvas="true"
            className={`w-full h-full object-contain pointer-events-none ${
              hasLiveCanvasFrame ? 'block' : 'hidden'
            }`}
          />

          {hasLiveCanvasFrame ? null : latestScreenFrame ? (
            <img
              src={latestScreenFrame}
              alt="Remote shared screen"
              className="w-full h-full object-contain pointer-events-none"
              draggable={false}
            />
          ) : (
            <div className="text-center px-6 space-y-3">
              <p className="text-sm font-semibold text-white pointer-events-none">
                {metrics.isScreenReceiving
                  ? 'Awaiting next video keyframe...'
                  : 'Waiting for Screen Share Permission on Target Device'}
              </p>
              <p className="text-xs text-slate-400 max-w-md mx-auto pointer-events-none">
                {viewOnly
                  ? 'Connected in View-Only mode. Start screen share on the host device to stream live frames.'
                  : touchMode === 'TRACKPAD_CURSOR'
                  ? 'Move cursor, click, drag, or scroll inside this window to control the target device.'
                  : 'Click, drag, or scroll inside this window to dispatch normalized WireProtocol touch and gesture commands.'}
              </p>
              {!viewOnly && !metrics.remoteInputReady && (
                <p className="inline-flex items-center gap-1.5 text-xs text-amber-400 bg-amber-500/10 border border-amber-500/30 rounded-lg px-3 py-1.5 pointer-events-none">
                  <ShieldAlert className="w-4 h-4 shrink-0" />
                  Remote Accessibility service is disabled on {metrics.peerName}. Enable WiFiLink Accessibility to allow pointer clicks.
                </p>
              )}
              {onRequestStreamControl && (
                <div
                  className="flex flex-wrap items-center justify-center gap-2"
                  onPointerDown={(e) => e.stopPropagation()}
                  onPointerUp={(e) => e.stopPropagation()}
                >
                  <button
                    type="button"
                    onClick={() => onRequestStreamControl({ requestKeyframe: true, requestHighFpsCapture: true })}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-lg wl-btn-primary"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Request Screen
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onRequestStreamControl({
                        requestKeyframe: true,
                        preferFastUiMirror: true,
                        requestHighFpsCapture: true,
                      })
                    }
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-lg border border-[#22304A] bg-[#0E1525] text-slate-200 hover:bg-[#1B263B]"
                  >
                    <Zap className="w-3.5 h-3.5 text-amber-400" />
                    Fast Mirror
                  </button>
                </div>
              )}
              {lastDispatch && (
                <p className="font-mono text-xs text-[#60A5FA] tabular-nums pointer-events-none">
                  Dispatched {lastDispatch}
                </p>
              )}
            </div>
          )}

          {/* Exact object-contain aligned Pointer / Ripple Overlay Box */}
          {!viewOnly && (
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

      {/* Bottom Virtual Keyboard & Full Android System Actions */}
      {!viewOnly && (
        <footer className="px-4 sm:px-5 py-2.5 border-t border-[#22304A] bg-[#141D2F] flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2 flex-1">
            <form onSubmit={handleSendText} className="flex items-center gap-2 flex-1 min-w-[220px] max-w-md">
              <Keyboard className="w-4 h-4 text-slate-400 shrink-0" />
              <input
                type="text"
                value={textDraft}
                onChange={(e) => setTextDraft(e.target.value)}
                placeholder="Type text to inject via WireProtocol input_text..."
                className="flex-1 min-w-0 px-3 py-1.5 text-xs rounded-lg border border-[#22304A] bg-[#0B1120] text-white focus:outline-none focus:ring-2 focus:ring-[#2B7FFF]"
              />
              <button
                type="submit"
                disabled={!textDraft}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg wl-btn-primary disabled:opacity-40 whitespace-nowrap shrink-0"
              >
                <Send className="w-3.5 h-3.5" />
                Send
              </button>
            </form>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  onSendInput({ type: 'input_key', keyCode: 67 });
                  setLastDispatch('input_key BACKSPACE');
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-[#233A63] bg-[#040A18] text-slate-200 hover:bg-[#142544] whitespace-nowrap shrink-0"
              >
                <Delete className="w-3.5 h-3.5" />
                Bksp
              </button>
              <button
                type="button"
                onClick={() => {
                  onSendInput({ type: 'input_key', keyCode: 66 });
                  setLastDispatch('input_key ENTER');
                }}
                className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-[#233A63] bg-[#040A18] text-slate-200 hover:bg-[#142544] whitespace-nowrap shrink-0"
              >
                Enter
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
            {(
              [
                ['BACK', 'Back', ArrowLeft],
                ['HOME', 'Home', Home],
                ['RECENTS', 'Recents', Layers],
                ['NOTIFICATIONS', 'Shades', Bell],
                ['POWER_DIALOG', 'Power', Power],
                ['VOLUME_DOWN', 'Vol -', Volume2],
                ['VOLUME_UP', 'Vol +', Volume2],
                ['VOLUME_MUTE', 'Mute', VolumeX],
                ['LOCK_SCREEN', 'Lock', Lock],
              ] as const
            ).map(([action, label, Icon]) => (
              <button
                key={action}
                type="button"
                onClick={() => onSendSystemAction(action)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-[#233A63] bg-[#040A18] text-slate-200 hover:bg-[#142544] whitespace-nowrap shrink-0"
              >
                <Icon className="w-3.5 h-3.5" />
                {label}
              </button>
            ))}
          </div>
        </footer>
      )}
    </div>
  );
}
