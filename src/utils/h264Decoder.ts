// High-FPS WebCodecs H.264 + Hardware-Accelerated JPEG Canvas Renderer for WiFiLink TYPE_VIDEO streams

const FLAG_KEYFRAME = 1 << 0;
const FLAG_CODEC_CONFIG = 1 << 1;

interface NalSlice {
  startCodeOffset: number;
  nalOffset: number;
  endOffset: number;
  nalType: number;
}

export interface SlotVideoDimensions {
  width: number;
  height: number;
  hasFrame: boolean;
}

function splitAnnexBNals(bytes: Uint8Array): NalSlice[] {
  const startOffsets: { startCodeOffset: number; nalOffset: number }[] = [];
  let i = 0;
  while (i + 3 <= bytes.length) {
    if (bytes[i] === 0 && bytes[i + 1] === 0) {
      if (bytes[i + 2] === 1) {
        startOffsets.push({ startCodeOffset: i, nalOffset: i + 3 });
        i += 3;
        continue;
      }
      if (i + 4 <= bytes.length && bytes[i + 2] === 0 && bytes[i + 3] === 1) {
        startOffsets.push({ startCodeOffset: i, nalOffset: i + 4 });
        i += 4;
        continue;
      }
    }
    i += 1;
  }

  if (startOffsets.length === 0 && bytes.length > 0) {
    return [
      {
        startCodeOffset: 0,
        nalOffset: 0,
        endOffset: bytes.length,
        nalType: bytes[0] & 0x1f,
      },
    ];
  }

  return startOffsets.map((entry, idx) => {
    const endOffset = idx + 1 < startOffsets.length ? startOffsets[idx + 1].startCodeOffset : bytes.length;
    const nalType = entry.nalOffset < endOffset ? bytes[entry.nalOffset] & 0x1f : 0;
    return {
      startCodeOffset: entry.startCodeOffset,
      nalOffset: entry.nalOffset,
      endOffset,
      nalType,
    };
  });
}

function buildAvcCodecString(spsNal: Uint8Array): string {
  if (spsNal.length >= 4) {
    const profile = spsNal[1].toString(16).padStart(2, '0').toUpperCase();
    const constraints = spsNal[2].toString(16).padStart(2, '0').toUpperCase();
    const level = spsNal[3].toString(16).padStart(2, '0').toUpperCase();
    return `avc1.${profile}${constraints}${level}`;
  }
  return 'avc1.42E01F';
}

function ensureAnnexBPrefix(bytes: Uint8Array): Uint8Array {
  if (
    bytes.length >= 4 &&
    bytes[0] === 0 &&
    bytes[1] === 0 &&
    ((bytes[2] === 0 && bytes[3] === 1) || bytes[2] === 1)
  ) {
    return bytes;
  }
  const out = new Uint8Array(4 + bytes.length);
  out[0] = 0;
  out[1] = 0;
  out[2] = 0;
  out[3] = 1;
  out.set(bytes, 4);
  return out;
}

function base64ToBytes(b64: string): Uint8Array {
  const rawBin = window.atob(b64);
  const rawBytes = new Uint8Array(rawBin.length);
  for (let i = 0; i < rawBin.length; i += 1) {
    rawBytes[i] = rawBin.charCodeAt(i);
  }
  return rawBytes;
}

class SlotVideoRenderer {
  private slotIndex: number;
  private onDimensions: (slotIndex: number, dims: SlotVideoDimensions) => void;
  private onLegacyFrame?: (slotIndex: number, dataUrl: string, width: number, height: number) => void;
  private onRequestKeyframe: (slotIndex: number) => void;

  private decoder: VideoDecoder | null = null;
  private attachedCanvases = new Set<HTMLCanvasElement>();
  private offscreenCanvas: HTMLCanvasElement | null = null;
  private offscreenCtx: CanvasRenderingContext2D | null = null;

  private spsAnnexB: Uint8Array | null = null;
  private ppsAnnexB: Uint8Array | null = null;
  private codecString = 'avc1.42E01F';
  private configuredCodec: string | null = null;
  private waitingForKeyframe = true;
  private lastKeyframeReqMs = 0;
  private lastLegacyEmitMs = 0;
  private ptsCounter = 0;

  private currentWidth = 0;
  private currentHeight = 0;
  private hasRenderedFrame = false;
  private jpegBusy = false;
  private pendingJpeg: { bytes: Uint8Array; width?: number; height?: number } | null = null;

  constructor(
    slotIndex: number,
    onDimensions: (slotIndex: number, dims: SlotVideoDimensions) => void,
    onRequestKeyframe: (slotIndex: number) => void,
    onLegacyFrame?: (slotIndex: number, dataUrl: string, width: number, height: number) => void
  ) {
    this.slotIndex = slotIndex;
    this.onDimensions = onDimensions;
    this.onRequestKeyframe = onRequestKeyframe;
    this.onLegacyFrame = onLegacyFrame;
  }

  public isH264Supported(): boolean {
    return typeof VideoDecoder !== 'undefined' && typeof EncodedVideoChunk !== 'undefined';
  }

  public registerCanvas(canvas: HTMLCanvasElement) {
    this.attachedCanvases.add(canvas);
    if (this.hasRenderedFrame && this.offscreenCanvas && this.offscreenCanvas.width > 0) {
      if (canvas.width !== this.offscreenCanvas.width || canvas.height !== this.offscreenCanvas.height) {
        canvas.width = this.offscreenCanvas.width;
        canvas.height = this.offscreenCanvas.height;
      }
      const ctx = canvas.getContext('2d');
      ctx?.drawImage(this.offscreenCanvas, 0, 0, canvas.width, canvas.height);
    }
  }

  public unregisterCanvas(canvas: HTMLCanvasElement) {
    this.attachedCanvases.delete(canvas);
  }

  public captureScreenshotDataUrl(): string | null {
    if (this.offscreenCanvas && this.hasRenderedFrame && this.offscreenCanvas.width > 0) {
      try {
        return this.offscreenCanvas.toDataURL('image/jpeg', 0.9);
      } catch {
        return null;
      }
    }
    for (const c of this.attachedCanvases) {
      if (c.width > 0 && c.height > 0) {
        try {
          return c.toDataURL('image/jpeg', 0.9);
        } catch {
          // ignore
        }
      }
    }
    return null;
  }

  public pushH264Base64(params: {
    base64: string;
    flags: number;
    ptsUs?: number;
    width?: number;
    height?: number;
  }) {
    if (!this.isH264Supported() || !params.base64) return;
    this.pushH264Bytes({
      bytes: base64ToBytes(params.base64),
      flags: params.flags,
      ptsUs: params.ptsUs,
      width: params.width,
      height: params.height,
    });
  }

  public pushH264Bytes(params: {
    bytes: Uint8Array;
    flags: number;
    ptsUs?: number;
    width?: number;
    height?: number;
  }) {
    if (!this.isH264Supported() || params.bytes.length === 0) return;

    const annexB = ensureAnnexBPrefix(params.bytes);
    const nals = splitAnnexBNals(annexB);

    let hasSps = false;
    let hasIdr = (params.flags & FLAG_KEYFRAME) !== 0;
    let hasSlice = false;

    for (const nal of nals) {
      if (nal.nalType === 7) {
        hasSps = true;
        const nalPayload = annexB.subarray(nal.nalOffset, nal.endOffset);
        this.codecString = buildAvcCodecString(nalPayload);
        this.spsAnnexB = annexB.slice(nal.startCodeOffset, nal.endOffset);
      } else if (nal.nalType === 8) {
        this.ppsAnnexB = annexB.slice(nal.startCodeOffset, nal.endOffset);
      } else if (nal.nalType === 5) {
        hasIdr = true;
        hasSlice = true;
      } else if (nal.nalType === 1) {
        hasSlice = true;
      }
    }

    const isConfigOnly =
      ((params.flags & FLAG_CODEC_CONFIG) !== 0 && !hasSlice) ||
      (nals.length > 0 &&
        nals.every((n) => n.nalType === 6 || n.nalType === 7 || n.nalType === 8 || n.nalType === 9));

    this.ensureConfigured();

    if (isConfigOnly) {
      return;
    }

    if (!this.decoder || this.decoder.state !== 'configured') {
      this.requestKeyframeThrottled();
      return;
    }

    if (this.waitingForKeyframe && !hasIdr) {
      this.requestKeyframeThrottled();
      return;
    }

    let payload = annexB;
    if (hasIdr && !hasSps && this.spsAnnexB) {
      const pps = this.ppsAnnexB ?? new Uint8Array(0);
      const combined = new Uint8Array(this.spsAnnexB.length + pps.length + annexB.length);
      combined.set(this.spsAnnexB, 0);
      combined.set(pps, this.spsAnnexB.length);
      combined.set(annexB, this.spsAnnexB.length + pps.length);
      payload = combined;
    }

    // Keep real-time latency crisp by dropping queued delta frames if decoder backs up
    if (this.decoder.decodeQueueSize > 3 && !hasIdr) {
      return;
    }

    const timestamp =
      typeof params.ptsUs === 'number' && params.ptsUs > 0
        ? params.ptsUs
        : (this.ptsCounter += 33_333);

    try {
      const chunk = new EncodedVideoChunk({
        type: hasIdr ? 'key' : 'delta',
        timestamp,
        data: payload,
      });
      this.decoder.decode(chunk);
      if (hasIdr) {
        this.waitingForKeyframe = false;
      }
    } catch {
      this.waitingForKeyframe = true;
      this.requestKeyframeThrottled();
    }
  }

  public pushJpegBase64(base64: string, width?: number, height?: number) {
    if (!base64) return;
    this.pushJpegBytes(base64ToBytes(base64), width, height);
  }

  public pushJpegBytes(bytes: Uint8Array, width?: number, height?: number) {
    if (bytes.length === 0) return;
    if (this.jpegBusy) {
      // Latest-frame wins: replace stale queued JPEG instead of building lag queue
      this.pendingJpeg = { bytes, width, height };
      return;
    }
    this.decodeAndDrawJpeg(bytes, width, height);
  }

  private decodeAndDrawJpeg(bytes: Uint8Array, hintWidth?: number, hintHeight?: number) {
    this.jpegBusy = true;
    const copy = bytes.buffer instanceof ArrayBuffer
      ? bytes
      : new Uint8Array(bytes);
    const blob = new Blob([copy as Uint8Array<ArrayBuffer>], { type: 'image/jpeg' });
    if (typeof createImageBitmap !== 'function') {
      const url = URL.createObjectURL(blob);
      const img = new Image();
      img.onload = () => {
        try {
          this.drawSource(img, img.naturalWidth || hintWidth || 1280, img.naturalHeight || hintHeight || 720);
        } finally {
          URL.revokeObjectURL(url);
          this.finishJpegCycle();
        }
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        this.finishJpegCycle();
      };
      img.src = url;
      return;
    }

    createImageBitmap(blob)
      .then((bitmap) => {
        try {
          this.drawSource(
            bitmap,
            bitmap.width || hintWidth || 1280,
            bitmap.height || hintHeight || 720
          );
        } finally {
          bitmap.close();
        }
      })
      .catch(() => {
        // ignore corrupt partial JPEG frame
      })
      .finally(() => {
        this.finishJpegCycle();
      });
  }

  private finishJpegCycle() {
    this.jpegBusy = false;
    const next = this.pendingJpeg;
    if (next) {
      this.pendingJpeg = null;
      this.decodeAndDrawJpeg(next.bytes, next.width, next.height);
    }
  }

  private ensureConfigured() {
    if (!this.isH264Supported()) return;
    if (this.decoder && this.decoder.state === 'closed') {
      this.decoder = null;
      this.configuredCodec = null;
      this.waitingForKeyframe = true;
    }
    if (!this.decoder) {
      this.decoder = new VideoDecoder({
        output: (frame) => this.handleDecodedFrame(frame),
        error: () => {
          this.configuredCodec = null;
          this.waitingForKeyframe = true;
          this.requestKeyframeThrottled();
        },
      });
    }
    if (this.decoder.state === 'unconfigured' || this.configuredCodec !== this.codecString) {
      try {
        this.decoder.configure({
          codec: this.codecString,
          optimizeForLatency: true,
        });
        this.configuredCodec = this.codecString;
      } catch {
        if (this.codecString !== 'avc1.42E01F') {
          try {
            this.decoder.configure({
              codec: 'avc1.42E01F',
              optimizeForLatency: true,
            });
            this.configuredCodec = 'avc1.42E01F';
          } catch {
            // ignore
          }
        }
      }
    }
  }

  private handleDecodedFrame(frame: VideoFrame) {
    try {
      const w = frame.displayWidth || frame.codedWidth || 0;
      const h = frame.displayHeight || frame.codedHeight || 0;
      if (w > 0 && h > 0) {
        this.drawSource(frame, w, h);
      }
    } finally {
      frame.close();
    }
  }

  private drawSource(source: CanvasImageSource, w: number, h: number) {
    const dimsChanged = !this.hasRenderedFrame || this.currentWidth !== w || this.currentHeight !== h;
    this.currentWidth = w;
    this.currentHeight = h;
    this.hasRenderedFrame = true;

    // Keep backing offscreen canvas for instant paint on new mounts (e.g. modal open) and zero-delay screenshots
    if (!this.offscreenCanvas) {
      this.offscreenCanvas = document.createElement('canvas');
      this.offscreenCtx = this.offscreenCanvas.getContext('2d', { alpha: false });
    }
    if (this.offscreenCanvas.width !== w || this.offscreenCanvas.height !== h) {
      this.offscreenCanvas.width = w;
      this.offscreenCanvas.height = h;
    }
    this.offscreenCtx?.drawImage(source, 0, 0, w, h);

    for (const canvas of this.attachedCanvases) {
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      const ctx = canvas.getContext('2d', { alpha: false });
      ctx?.drawImage(source, 0, 0, w, h);
    }

    if (dimsChanged) {
      this.onDimensions(this.slotIndex, { width: w, height: h, hasFrame: true });
    }

    // Legacy React state thumbnail fallback only when no <canvas> is mounted for this slot
    if (this.attachedCanvases.size === 0 && this.onLegacyFrame && this.offscreenCanvas) {
      const now = performance.now();
      if (now - this.lastLegacyEmitMs >= 33) {
        this.lastLegacyEmitMs = now;
        try {
          const dataUrl = this.offscreenCanvas.toDataURL('image/jpeg', 0.78);
          this.onLegacyFrame(this.slotIndex, dataUrl, w, h);
        } catch {
          // ignore
        }
      }
    }
  }

  private requestKeyframeThrottled() {
    const now = Date.now();
    if (now - this.lastKeyframeReqMs >= 1000) {
      this.lastKeyframeReqMs = now;
      this.onRequestKeyframe(this.slotIndex);
    }
  }

  public reset() {
    this.spsAnnexB = null;
    this.ppsAnnexB = null;
    this.configuredCodec = null;
    this.waitingForKeyframe = true;
    this.lastLegacyEmitMs = 0;
    this.pendingJpeg = null;
    this.jpegBusy = false;
    this.hasRenderedFrame = false;
    this.currentWidth = 0;
    this.currentHeight = 0;
    for (const canvas of this.attachedCanvases) {
      const ctx = canvas.getContext('2d');
      ctx?.clearRect(0, 0, canvas.width, canvas.height);
    }
    if (this.decoder) {
      try {
        if (this.decoder.state !== 'closed') {
          this.decoder.close();
        }
      } catch {
        // ignore
      }
      this.decoder = null;
    }
    this.onDimensions(this.slotIndex, { width: 0, height: 0, hasFrame: false });
  }
}

export class H264SlotDecoderPool {
  private renderers = new Map<number, SlotVideoRenderer>();
  private canvasBindings = new Map<number, Set<HTMLCanvasElement>>();
  private onDimensions: (slotIndex: number, dims: SlotVideoDimensions) => void;
  private onRequestKeyframe: (slotIndex: number) => void;
  private onLegacyFrame?: (slotIndex: number, dataUrl: string, width: number, height: number) => void;

  constructor(
    onDimensions: (slotIndex: number, dims: SlotVideoDimensions) => void,
    onRequestKeyframe: (slotIndex: number) => void,
    onLegacyFrame?: (slotIndex: number, dataUrl: string, width: number, height: number) => void
  ) {
    this.onDimensions = onDimensions;
    this.onRequestKeyframe = onRequestKeyframe;
    this.onLegacyFrame = onLegacyFrame;
  }

  private getOrCreate(slotIndex: number): SlotVideoRenderer {
    let r = this.renderers.get(slotIndex);
    if (!r) {
      r = new SlotVideoRenderer(
        slotIndex,
        this.onDimensions,
        this.onRequestKeyframe,
        this.onLegacyFrame
      );
      const bound = this.canvasBindings.get(slotIndex);
      if (bound) {
        for (const c of bound) {
          r.registerCanvas(c);
        }
      }
      this.renderers.set(slotIndex, r);
    }
    return r;
  }

  public registerCanvas(slotIndex: number, canvas: HTMLCanvasElement) {
    let set = this.canvasBindings.get(slotIndex);
    if (!set) {
      set = new Set();
      this.canvasBindings.set(slotIndex, set);
    }
    set.add(canvas);
    this.getOrCreate(slotIndex).registerCanvas(canvas);
  }

  public unregisterCanvas(slotIndex: number, canvas: HTMLCanvasElement) {
    this.canvasBindings.get(slotIndex)?.delete(canvas);
    this.renderers.get(slotIndex)?.unregisterCanvas(canvas);
  }

  public captureScreenshot(slotIndex: number): string | null {
    return this.renderers.get(slotIndex)?.captureScreenshotDataUrl() ?? null;
  }

  public pushPacket(
    slotIndex: number,
    packet: { base64: string; flags: number; ptsUs?: number; width?: number; height?: number }
  ) {
    this.getOrCreate(slotIndex).pushH264Base64(packet);
  }

  public pushBinaryFrame(params: {
    slotIndex: number;
    codec: 'h264' | 'jpeg';
    bytes: Uint8Array;
    flags: number;
    ptsUs?: number;
    width?: number;
    height?: number;
  }) {
    const r = this.getOrCreate(params.slotIndex);
    if (params.codec === 'h264') {
      r.pushH264Bytes({
        bytes: params.bytes,
        flags: params.flags,
        ptsUs: params.ptsUs,
        width: params.width,
        height: params.height,
      });
    } else {
      r.pushJpegBytes(params.bytes, params.width, params.height);
    }
  }

  public pushJpegBase64(slotIndex: number, base64: string, width?: number, height?: number) {
    this.getOrCreate(slotIndex).pushJpegBase64(base64, width, height);
  }

  public resetSlot(slotIndex: number) {
    const r = this.renderers.get(slotIndex);
    if (r) {
      r.reset();
      this.renderers.delete(slotIndex);
    } else {
      this.onDimensions(slotIndex, { width: 0, height: 0, hasFrame: false });
    }
  }

  public resetAll() {
    for (const r of this.renderers.values()) {
      r.reset();
    }
    this.renderers.clear();
  }
}
