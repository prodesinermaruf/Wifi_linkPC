import {
  ArrowLeft,
  Bell,
  Camera,
  Delete,
  Headphones,
  Home,
  Keyboard,
  Layers,
  Lock,
  MousePointer,
  PhoneOff,
  Power,
  Send,
  Touchpad,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import type {
  AudioSourceMode,
  RemoteAudioState,
  SessionMetrics,
  SystemActionType,
  TouchControlMode,
} from '../types';

interface RemoteViewerModalProps {
  metrics: SessionMetrics;
  viewOnly: boolean;
  touchMode: TouchControlMode;
  latestScreenFrame: string | null;
  audioState: RemoteAudioState;
  onToggleTouchMode: (mode: TouchControlMode) => void;
  onToggleAudio: (enabled: boolean, source: AudioSourceMode) => void;
  onSetAudioMuted: (muted: boolean) => void;
  onSendInput: (payload: Record<string, unknown>) => void;
  onSendSystemAction: (action: SystemActionType) => void;
  onDisconnect: () => void;
  onClose: () => void;
}

export function RemoteViewerModal({
  metrics,
  viewOnly,
  touchMode,
  latestScreenFrame,
  audioState,
  onToggleTouchMode,
  onToggleAudio,
  onSetAudioMuted,
  onSendInput,
  onSendSystemAction,
  onDisconnect,
  onClose,
}: RemoteViewerModalProps) {
  const [textDraft, setTextDraft] = useState('');
  const [cursorNorm, setCursorNorm] = useState<{ x: number; y: number }>({ x: 0.5, y: 0.5 });
  const [ripple, setRipple] = useState<{ x: number; y: number; key: number } | null>(null);
  const [lastDispatch, setLastDispatch] = useState<string | null>(null);

  const surfaceRef = useRef<HTMLDivElement>(null);
  const dragStartRef = useRef<{ x: number; y: number; ts: number } | null>(null);
  const lastMoveSentRef = useRef<number>(0);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const normalizePoint = (clientX: number, clientY: number) => {
    const rect = surfaceRef.current?.getBoundingClientRect();
    if (!rect) return { xNorm: 0.5, yNorm: 0.5 };
    return {
      xNorm: Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width))),
      yNorm: Math.max(0, Math.min(1, (clientY - rect.top) / Math.max(1, rect.height))),
    };
  };

  const triggerRipple = (x: number, y: number) => {
    setRipple({ x, y, key: Date.now() });
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (viewOnly) return;
    const { xNorm, yNorm } = normalizePoint(e.clientX, e.clientY);
    dragStartRef.current = { x: xNorm, y: yNorm, ts: Date.now() };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (viewOnly || touchMode !== 'TRACKPAD_CURSOR') return;
    const { xNorm, yNorm } = normalizePoint(e.clientX, e.clientY);
    setCursorNorm({ x: xNorm, y: yNorm });
    const now = Date.now();
    if (now - lastMoveSentRef.current >= 40) {
      lastMoveSentRef.current = now;
      onSendInput({ type: 'input_move', xNorm, yNorm });
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (viewOnly) return;
    const { xNorm, yNorm } = normalizePoint(e.clientX, e.clientY);
    const start = dragStartRef.current;
    dragStartRef.current = null;

    if (start) {
      const dist = Math.hypot(xNorm - start.x, yNorm - start.y);
      const durationMs = Math.max(40, Date.now() - start.ts);
      if (dist > 0.03) {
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

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (viewOnly) return;
    const { xNorm, yNorm } = normalizePoint(e.clientX, e.clientY);
    onSendInput({
      type: 'input_scroll',
      xNorm,
      yNorm,
      deltaX: Math.round(e.deltaX),
      deltaY: Math.round(e.deltaY),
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
    if (!latestScreenFrame) return;
    const a = document.createElement('a');
    a.href = latestScreenFrame;
    a.download = `wifilink-${metrics.peerName.replace(/\s+/g, '-').toLowerCase()}-${Date.now()}.jpg`;
    a.click();
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#0B1120]/95 text-slate-100 flex flex-col">
      {/* Top Viewer Telemetry Bar */}
      <header className="px-5 py-3 border-b border-[#22304A] bg-[#0D1424] flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onClose}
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
            <p className="text-xs font-mono text-slate-400 tabular-nums">
              {metrics.host}:{metrics.port} · {metrics.tlsProtocol} · RTT {metrics.rttMs} ms ·{' '}
              {metrics.fps} fps · {metrics.bitrateKbps} kbps
              {metrics.batteryPercent !== null ? ` · Bat ${metrics.batteryPercent}%` : ''}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={!latestScreenFrame}
            onClick={handleScreenshot}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl border border-[#22304A] bg-[#141D2F] text-slate-200 hover:bg-[#1B263B] disabled:opacity-40 whitespace-nowrap shrink-0"
          >
            <Camera className="w-3.5 h-3.5 text-[#38BDF8]" />
            Screenshot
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

      {/* Interactive Screen / Touch Viewport */}
      <div className="flex-1 min-h-0 p-3 sm:p-4 flex items-center justify-center overflow-hidden">
        <div
          ref={surfaceRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onWheel={handleWheel}
          onContextMenu={(e) => e.preventDefault()}
          className="relative w-full max-w-5xl h-full rounded-xl border border-[#22304A] bg-[#141D2F] flex items-center justify-center overflow-hidden cursor-crosshair select-none touch-none"
        >
          {latestScreenFrame ? (
            <img
              src={latestScreenFrame}
              alt="Remote shared screen"
              className="w-full h-full object-contain pointer-events-none"
              draggable={false}
            />
          ) : (
            <div className="text-center px-6 space-y-2 pointer-events-none">
              <p className="text-sm font-semibold text-white">
                {metrics.isScreenReceiving
                  ? 'Awaiting next video keyframe...'
                  : 'Remote Input Surface Ready'}
              </p>
              <p className="text-xs text-slate-400 max-w-md">
                {viewOnly
                  ? 'Connected in View-Only mode. Start screen share on the host device to stream live frames.'
                  : touchMode === 'TRACKPAD_CURSOR'
                  ? 'Move cursor, click, drag, or scroll to dispatch WireProtocol input_move, input_tap, input_drag, and input_scroll commands.'
                  : 'Click, drag, or scroll inside this surface to dispatch normalized WireProtocol touch and gesture commands.'}
              </p>
              {lastDispatch && (
                <p className="font-mono text-xs text-[#60A5FA] tabular-nums">
                  Dispatched {lastDispatch}
                </p>
              )}
            </div>
          )}

          {!viewOnly && touchMode === 'TRACKPAD_CURSOR' && (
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
      </div>

      {/* Bottom Virtual Keyboard & Full Android System Actions */}
      {!viewOnly && (
        <footer className="px-5 py-3 border-t border-[#22304A] bg-[#141D2F] flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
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
