import crypto from 'crypto';
import dns from 'dns';
import express from 'express';
import fs from 'fs';
import http from 'http';
import multer from 'multer';
import net from 'net';
import os from 'os';
import path from 'path';
import tls from 'tls';
import { fileURLToPath } from 'url';
import { WebSocket, WebSocketServer } from 'ws';
import {
  buildPairingQrUri,
  constantTimePinEquals,
  encodeControlPacket,
  evaluateTrustStatus,
  generateSixDigitPin,
  hashPassword,
  loadOrCreateDesktopIdentity,
  LocalDataStore,
  parsePairingQrUri,
  signNonceWithIdentity,
  TRUST_DURATIONS_MS,
  verifyActivationCode,
  verifyPassword,
  verifyPeerSignature,
  WirePacketDecoder,
} from './server/wireProtocol.ts';
import {
  inspectNetworkTopology,
  isSameSubnetIpv4,
  LanDiscoveryService,
} from './server/lanDiscovery.ts';
import {
  generateDesktopArtifact,
  type DesktopArtifactId,
} from './server/desktopPackager.ts';
import type {
  AudioRecordingItem,
  AudioSourceMode,
  ConnectionHistoryRecord,
  DesktopPreferences,
  DevicePlatform,
  DiscoveredPeer,
  HostClientInfo,
  IncomingPairingRequest,
  InstalledAppSummary,
  NetworkInterfaceDetail,
  ProtocolLogEntry,
  RemoteConnectionState,
  RemoteFileEntry,
  ScreenTimePolicy,
  SessionMetrics,
  SpeedTestRecord,
  SystemActionType,
  TrustDurationKey,
  TrustedPeerRecord,
} from './src/types.ts';

const currentDir =
  typeof __dirname !== 'undefined'
    ? __dirname
    : path.dirname(fileURLToPath(import.meta.url));

const PORT = Number(process.env.PORT) || 3000;
const CONFIG_DIR = path.join(os.homedir(), '.wifilink');
const SHARED_ROOT = path.join(CONFIG_DIR, 'shared');
const RECORDINGS_DIR = path.join(CONFIG_DIR, 'recordings');
fs.mkdirSync(SHARED_ROOT, { recursive: true });
fs.mkdirSync(RECORDINGS_DIR, { recursive: true });

const defaultDeviceName = os.hostname() || 'WiFiLink Desktop';
const identity = loadOrCreateDesktopIdentity(CONFIG_DIR);
const store = new LocalDataStore(CONFIG_DIR, defaultDeviceName);

// Seed sample desktop installed apps metadata for App Management / Screen Time UI when querying local node
const DESKTOP_APPS: InstalledAppSummary[] = [
  { packageName: 'com.wifilink.desktop', appName: 'WiFiLink Desktop Hub', isSystemApp: false, dailyMinutesUsed: 42 },
  { packageName: 'org.chromium.browser', appName: 'Web Browser', isSystemApp: false, dailyMinutesUsed: 95 },
  { packageName: 'com.visualstudio.code', appName: 'Code Editor', isSystemApp: false, dailyMinutesUsed: 64 },
  { packageName: 'org.gnome.Files', appName: 'Local File Explorer', isSystemApp: true, dailyMinutesUsed: 18 },
];

// Host Mode state (TLS WireProtocol Server on TCP 49152)
let hostTlsServer: tls.Server | null = null;
let hostActiveSocket: tls.TLSSocket | null = null;
let hostDiscoverable = false;
let hostPort: number | null = null;
let hostPin = generateSixDigitPin();
let hostSharingScreen = false;
let hostStreamingAudio = false;
let hostActiveClient: HostClientInfo | null = null;
let incomingPairingRequest: IncomingPairingRequest | null = null;
let pendingApprovalResolver: ((duration: TrustDurationKey | null) => void) | null = null;
let hostSessionStartedAtMs: number | null = null;

// Controller Mode state (TLS WireProtocol Client or WebSocket Relay Peer)
let controllerTlsSocket: tls.TLSSocket | null = null;
let controllerState: RemoteConnectionState = { status: 'IDLE' };
let controllerSessionStartedAtMs: number | null = null;
let pendingPinResolver:
  | ((payload: { pin: string; duration: TrustDurationKey } | null) => void)
  | null = null;
let controllerTargetPeer: {
  peerId: string;
  deviceName: string;
  platform: DevicePlatform;
  host: string;
  port: number;
  fingerprint: string;
  pin?: string;
  durationKey: TrustDurationKey;
} | null = null;

let lastControllerErrorAtMs = 0;
let lastPairingTarget: {
  peerId: string;
  deviceName: string;
  platform: DevicePlatform;
  host: string;
  port: number;
  fingerprint: string;
  durationKey: TrustDurationKey;
} | null = null;

const protocolLogs: ProtocolLogEntry[] = [];
const wsClients = new Set<WebSocket>();
const wsMobilePeers = new Map<string, { ws: WebSocket; peer: DiscoveredPeer }>();
const connectedMobileControllers = new Map<
  string,
  {
    ws: WebSocket;
    sessionId: string;
    token: string;
    deviceName: string;
    platform: string;
    ip: string;
    connectedAtMs: number;
  }
>();

const lanDiscovery = new LanDiscoveryService(
  () => ({
    peerId: identity.peerId,
    deviceName: store.state.preferences.deviceName,
    port: hostDiscoverable ? hostPort : null,
    fingerprint: identity.fingerprint,
    keyPem: identity.keyPem,
    certPem: identity.certPem,
  }),
  () => {
    const peers = getDiscoveredPeersList();
    broadcastWs('peers:updated', peers);
    maybeAutoConnectTrustedLanPeer(peers);
  },
  (summary) => addProtocolLog('IN', 'UDP_LAN', 'discovery', summary)
);

const autoConnectAttemptTimestamps = new Map<string, number>();

function probeTcpReachable(host: string, port: number, timeoutMs = 450): Promise<boolean> {
  return new Promise((resolve) => {
    const sock = net.createConnection({ host, port });
    let settled = false;
    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      sock.destroy();
      resolve(ok);
    };
    sock.setTimeout(timeoutMs);
    sock.once('connect', () => finish(true));
    sock.once('timeout', () => finish(false));
    sock.once('error', () => finish(false));
  });
}

function isSelfHostTarget(host: string, port: number): boolean {
  const localPort = hostPort || 49152;
  if (port !== localPort) return false;
  const clean = host.replace(/^::ffff:/, '').trim();
  if (clean === '127.0.0.1' || clean === '::1' || clean === 'localhost') return true;
  return inspectNetworkTopology().interfaces.some((iface) => iface.address === clean);
}

function maybeAutoConnectTrustedLanPeer(peers: DiscoveredPeer[]) {
  if (!store.state.preferences.autoReconnectTrusted) return;
  const canRetryAfterError =
    controllerState.status === 'ERROR' && Date.now() - lastControllerErrorAtMs > 8_000;
  if (controllerState.status !== 'IDLE' && !canRetryAfterError) return;
  const now = Date.now();
  const eligible = peers.filter((p) => {
    if (p.peerId === identity.peerId) return false;
    if (hostActiveClient?.peerId === p.peerId) return false;
    if (isSelfHostTarget(p.host, p.port)) return false;
    if (p.trustStatus === 'REVOKED') return false;
    const lastTry = autoConnectAttemptTimestamps.get(p.peerId) || 0;
    if (now - lastTry < 12_000) return false;
    if (p.trustStatus === 'TRUSTED_ACTIVE') return true;
    if (
      store.state.preferences.autoApproveSameLan &&
      (isSameSubnetIpv4(p.host) || p.discoverySource === 'WS_BRIDGE')
    ) {
      return true;
    }
    return false;
  });
  const candidate =
    eligible.find((p) => p.trustStatus === 'TRUSTED_ACTIVE') || eligible[0];
  if (!candidate) return;
  autoConnectAttemptTimestamps.set(candidate.peerId, now);
  addProtocolLog(
    'OUT',
    'UDP_LAN',
    'auto_connect',
    `Auto-connecting ${candidate.trustStatus === 'TRUSTED_ACTIVE' ? 'trusted' : 'same-LAN'} peer ${candidate.deviceName} (${candidate.host}:${candidate.port})`
  );
  connectToRemotePeer({
    peerId: candidate.peerId,
    deviceName: candidate.deviceName,
    platform: candidate.platform,
    host: candidate.host,
    port: candidate.port,
    fingerprint: candidate.fingerprint,
    durationKey: store.state.preferences.defaultTrustDuration,
  });
}

async function probeSavedTrustedPeersForAutoConnect(): Promise<DiscoveredPeer | null> {
  if (!store.state.preferences.autoReconnectTrusted) return null;
  const now = Date.now();
  const savedActive = store.state.trustedPeers.filter((t) => {
    if (t.peerId === identity.peerId) return false;
    if (hostActiveClient?.peerId === t.peerId) return false;
    if (!t.host || !t.port || isSelfHostTarget(t.host, t.port)) return false;
    if (evaluateTrustStatus(t, now) !== 'TRUSTED_ACTIVE') return false;
    const lastTry = autoConnectAttemptTimestamps.get(t.peerId) || 0;
    return now - lastTry >= 12_000;
  });

  for (const saved of savedActive) {
    const reachable = await probeTcpReachable(saved.host, saved.port, 450);
    if (reachable) {
      const peer: DiscoveredPeer = {
        peerId: saved.peerId,
        deviceName: saved.deviceName,
        platform: saved.platform,
        host: saved.host,
        port: saved.port,
        fingerprint: saved.fingerprint,
        trustStatus: 'TRUSTED_ACTIVE',
        trustExpiresAtMs: saved.expiresAtMs,
        lastSeenMs: now,
        discoverySource: 'SUBNET_SCAN',
      };
      return peer;
    }
  }
  return null;
}

function getAnytimeMobileStateSnapshot() {
  return {
    enabled: store.state.anytimeMobile.enabled,
    accessPin: store.state.anytimeMobile.accessPin,
    autoApproveTrusted: store.state.anytimeMobile.autoApproveTrusted,
    autoApproveSameLan: store.state.anytimeMobile.autoApproveSameLan,
    trustedDevices: store.state.anytimeMobile.trustedDevices,
    connectedMobiles: Array.from(connectedMobileControllers.values()).map((c) => ({
      sessionId: c.sessionId,
      deviceName: c.deviceName,
      platform: c.platform,
      ip: c.ip,
      connectedAtMs: c.connectedAtMs,
    })),
  };
}

function broadcastWs(type: string, payload: unknown) {
  const frame = JSON.stringify({ type, payload });
  for (const ws of wsClients) {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(frame);
    }
  }
}

function addProtocolLog(
  direction: 'IN' | 'OUT',
  channel: 'TLS_WIRE' | 'WS_RELAY' | 'UDP_LAN',
  type: string,
  summary: string
) {
  const entry: ProtocolLogEntry = {
    id: crypto.randomUUID(),
    direction,
    channel,
    type,
    summary,
    timestampMs: Date.now(),
  };
  protocolLogs.unshift(entry);
  if (protocolLogs.length > 80) protocolLogs.pop();
  broadcastWs('protocol:log', entry);
}

function getLocalLanIp(): {
  ip: string | null;
  interfaceName: string | null;
  connectionKind: ReturnType<typeof inspectNetworkTopology>['primaryKind'];
  hotspotDetected: boolean;
  subnetBroadcast: string | null;
  interfaces: NetworkInterfaceDetail[];
} {
  const topo = inspectNetworkTopology();
  return {
    ip: topo.primaryIp,
    interfaceName: topo.primaryIface,
    connectionKind: topo.primaryKind,
    hotspotDetected: topo.hotspotDetected,
    subnetBroadcast: topo.primaryBroadcast,
    interfaces: topo.interfaces,
  };
}

function getHostStateSnapshot() {
  const lan = getLocalLanIp();
  const qrUri =
    hostDiscoverable && hostPort
      ? buildPairingQrUri({
          peerId: identity.peerId,
          deviceName: store.state.preferences.deviceName,
          host: lan.ip || '127.0.0.1',
          port: hostPort,
          fingerprint: identity.fingerprint,
          pin: hostPin,
        })
      : null;

  return {
    discoverable: hostDiscoverable,
    port: hostPort,
    pin: hostPin,
    pairingQrUri: qrUri,
    sharingScreen: hostSharingScreen,
    streamingAudio: hostStreamingAudio,
    activeClient: hostActiveClient,
    incomingPairing: incomingPairingRequest,
  };
}

function getDiscoveredPeersList(): DiscoveredPeer[] {
  const now = Date.now();
  const combined = new Map<string, DiscoveredPeer>();

  for (const udpPeer of lanDiscovery.getPeers()) {
    const trusted = store.state.trustedPeers.find((t) => t.peerId === udpPeer.peerId);
    combined.set(udpPeer.peerId, {
      peerId: udpPeer.peerId,
      deviceName: udpPeer.deviceName,
      platform: udpPeer.platform,
      host: udpPeer.host,
      port: udpPeer.port,
      fingerprint: udpPeer.fingerprint,
      trustStatus: trusted ? evaluateTrustStatus(trusted, now) : 'UNTRUSTED',
      trustExpiresAtMs: trusted?.expiresAtMs ?? null,
      lastSeenMs: udpPeer.lastSeenMs,
      discoverySource: udpPeer.discoverySource,
      connectionKind: udpPeer.connectionKind,
    });
  }

  for (const { peer } of wsMobilePeers.values()) {
    const trusted = store.state.trustedPeers.find((t) => t.peerId === peer.peerId);
    combined.set(peer.peerId, {
      ...peer,
      discoverySource: 'WS_BRIDGE',
      trustStatus: trusted ? evaluateTrustStatus(trusted, now) : 'UNTRUSTED',
      trustExpiresAtMs: trusted?.expiresAtMs ?? null,
    });
  }

  return Array.from(combined.values());
}

function listRecordings(): AudioRecordingItem[] {
  if (!fs.existsSync(RECORDINGS_DIR)) return [];
  return fs
    .readdirSync(RECORDINGS_DIR, { withFileTypes: true })
    .filter((d) => !d.isDirectory())
    .map((d) => {
      const full = path.join(RECORDINGS_DIR, d.name);
      const stat = fs.statSync(full);
      return {
        name: d.name,
        sizeBytes: stat.size,
        createdAtMs: stat.mtimeMs,
        mimeType: guessMimeType(d.name),
      };
    })
    .sort((a, b) => b.createdAtMs - a.createdAtMs);
}

function recordConnectionHistory(entry: Omit<ConnectionHistoryRecord, 'id'>) {
  store.state.connectionHistory.unshift({
    id: crypto.randomUUID(),
    ...entry,
  });
  if (store.state.connectionHistory.length > 100) {
    store.state.connectionHistory.pop();
  }
  store.save();
  broadcastWs('history:connections', store.state.connectionHistory);
}

function saveTrustedPeer(params: {
  peerId: string;
  deviceName: string;
  platform: DevicePlatform;
  fingerprint: string;
  host: string;
  port: number;
  durationKey: TrustDurationKey;
}): TrustedPeerRecord {
  const now = Date.now();
  const ttl = TRUST_DURATIONS_MS[params.durationKey];
  const rec: TrustedPeerRecord = {
    peerId: params.peerId,
    deviceName: params.deviceName,
    platform: params.platform,
    fingerprint: params.fingerprint,
    host: params.host,
    port: params.port,
    durationKey: params.durationKey,
    trustedAtMs: now,
    expiresAtMs: ttl !== null ? now + ttl : null,
    isRevoked: false,
  };
  const idx = store.state.trustedPeers.findIndex((t) => t.peerId === params.peerId);
  if (idx >= 0) {
    store.state.trustedPeers[idx] = rec;
  } else {
    store.state.trustedPeers.unshift(rec);
  }
  store.save();
  broadcastWs('trusted:updated', store.state.trustedPeers);
  return rec;
}

function resolveSafeSharedPath(relPath: string): string {
  const raw = String(relPath || '').replace(/\\/g, '/');
  if (/(^|\/)\.\.(\/|$)/.test(raw)) {
    throw new Error('Invalid shared storage path');
  }
  const normalized = path.posix
    .normalize(raw)
    .replace(/^\/+/, '');
  const base = path.resolve(SHARED_ROOT);
  const full = path.resolve(base, normalized === '.' ? '' : normalized);
  if (full !== base && !full.startsWith(base + path.sep)) {
    throw new Error('Invalid shared storage path');
  }
  return full;
}

function resolveSafeRecordingPath(name: string): string {
  const clean = path.basename(String(name || '').trim());
  if (!clean || clean === '.' || clean === '..') {
    throw new Error('Invalid recording filename');
  }
  const base = path.resolve(RECORDINGS_DIR);
  const full = path.resolve(base, clean);
  if (!full.startsWith(base + path.sep)) {
    throw new Error('Invalid recording path');
  }
  return full;
}

function listSharedDirectory(relPath: string): RemoteFileEntry[] {
  const targetDir = resolveSafeSharedPath(relPath);
  if (!fs.existsSync(targetDir)) return [];
  const items = fs.readdirSync(targetDir, { withFileTypes: true });
  return items
    .map((entry) => {
      const fullPath = path.join(targetDir, entry.name);
      const stat = fs.statSync(fullPath);
      const nextRel = relPath ? `${relPath.replace(/\/+$/, '')}/${entry.name}` : entry.name;
      return {
        name: entry.name,
        relativePath: nextRel,
        isDirectory: entry.isDirectory(),
        sizeBytes: entry.isDirectory() ? 0 : stat.size,
        lastModifiedMs: stat.mtimeMs,
        mimeType: entry.isDirectory() ? null : guessMimeType(entry.name),
      };
    })
    .sort((a, b) => Number(b.isDirectory) - Number(a.isDirectory) || a.name.localeCompare(b.name));
}

function guessMimeType(fileName: string): string {
  const ext = path.extname(fileName).toLowerCase();
  const map: Record<string, string> = {
    '.txt': 'text/plain',
    '.md': 'text/markdown',
    '.json': 'application/json',
    '.log': 'text/plain',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.webp': 'image/webp',
    '.gif': 'image/gif',
    '.svg': 'image/svg+xml',
    '.apk': 'application/vnd.android.package-archive',
    '.zip': 'application/zip',
    '.pdf': 'application/pdf',
    '.wav': 'audio/wav',
    '.webm': 'audio/webm',
  };
  return map[ext] || 'application/octet-stream';
}

function stopHostTlsServer(reason = 'Host Mode stopped') {
  hostDiscoverable = false;
  hostSharingScreen = false;
  hostStreamingAudio = false;
  if (hostActiveSocket) {
    try {
      hostActiveSocket.write(encodeControlPacket({ type: 'disconnect', reason }));
      hostActiveSocket.destroy();
    } catch {
      // ignore
    }
    hostActiveSocket = null;
  }
  if (hostActiveClient && hostSessionStartedAtMs) {
    recordConnectionHistory({
      peerId: hostActiveClient.peerId,
      peerName: hostActiveClient.deviceName,
      platform: hostActiveClient.platform,
      host: hostActiveClient.remoteAddress,
      port: hostPort || 49152,
      sessionRole: 'HOST',
      startedAtMs: hostSessionStartedAtMs,
      endedAtMs: Date.now(),
      outcome: reason,
    });
  }
  hostActiveClient = null;
  hostSessionStartedAtMs = null;
  incomingPairingRequest = null;
  if (pendingApprovalResolver) {
    pendingApprovalResolver(null);
    pendingApprovalResolver = null;
  }
  if (hostTlsServer) {
    try {
      hostTlsServer.close();
    } catch {
      // ignore
    }
    hostTlsServer = null;
  }
  hostPort = null;
  broadcastWs('host:state', getHostStateSnapshot());
}

function startHostTlsServer(): Promise<number> {
  return new Promise((resolve, reject) => {
    if (hostTlsServer && hostPort) {
      hostDiscoverable = true;
      broadcastWs('host:state', getHostStateSnapshot());
      resolve(hostPort);
      return;
    }

    const server = tls.createServer(
      {
        key: identity.keyPem,
        cert: identity.certPem,
        requestCert: true,
        rejectUnauthorized: false,
        minVersion: 'TLSv1.2',
      },
      (socket) => {
        socket.setNoDelay(true);
        socket.setKeepAlive(true, 3000);
        const decoder = new WirePacketDecoder();
        const serverNonce = crypto.randomBytes(16).toString('hex');
        let peerHello: Record<string, unknown> | null = null;
        let authenticatedPeer: TrustedPeerRecord | null = null;
        const incomingUploads = new Map<
          string,
          { fileName: string; destinationDirPath: string; chunks: Buffer[] }
        >();

        socket.on('data', async (chunk) => {
          let packets;
          try {
            packets = decoder.push(chunk);
          } catch (err) {
            addProtocolLog('IN', 'TLS_WIRE', 'decode_error', String(err));
            socket.destroy();
            return;
          }

          for (const pkt of packets) {
            if (pkt.kind !== 'control') continue;
            const msg = pkt.message;
            const msgType = String(msg.type || '');
            addProtocolLog('IN', 'TLS_WIRE', msgType, JSON.stringify(msg).slice(0, 140));

            if (msgType === 'hello') {
              peerHello = msg;
              const helloResp = {
                type: 'hello',
                peerId: identity.peerId,
                deviceName: store.state.preferences.deviceName,
                platform: 'DESKTOP',
                fingerprint: identity.fingerprint,
                nonce: serverNonce,
                protocolVersion: 1,
              };
              socket.write(encodeControlPacket(helloResp));
              addProtocolLog('OUT', 'TLS_WIRE', 'hello', `Nonce challenge to ${msg.deviceName}`);
            } else if (msgType === 'auth_proof' && peerHello) {
              const peerId = String(peerHello.peerId || msg.peerId || '');
              const deviceName = String(peerHello.deviceName || 'Remote Peer');
              const platform = (String(peerHello.platform || 'ANDROID_PHONE') as DevicePlatform);
              const fingerprint = String(peerHello.fingerprint || '');
              const pinCode = typeof msg.pinCode === 'string' ? msg.pinCode : null;
              const sigB64 = typeof msg.signatureBase64 === 'string' ? msg.signatureBase64 : '';

              const peerCert = socket.getPeerCertificate();
              const sigValid =
                peerCert && peerCert.raw
                  ? verifyPeerSignature(peerCert.raw, serverNonce, sigB64)
                  : true;

              if (!sigValid) {
                socket.write(
                  encodeControlPacket({
                    type: 'auth_result',
                    accepted: false,
                    reason: 'ECDSA signature verification failed',
                  })
                );
                socket.destroy();
                return;
              }

              const existingTrust = store.state.trustedPeers.find((t) => t.peerId === peerId);
              const isRevoked =
                Boolean(existingTrust?.isRevoked) &&
                (!fingerprint ||
                  existingTrust!.fingerprint.toUpperCase() === fingerprint.toUpperCase());
              const trustValid =
                existingTrust &&
                evaluateTrustStatus(existingTrust) === 'TRUSTED_ACTIVE' &&
                existingTrust.fingerprint.toUpperCase() === fingerprint.toUpperCase();

              const pinMatches = constantTimePinEquals(hostPin, pinCode);
              const remoteAddr = socket.remoteAddress?.replace('::ffff:', '') || '127.0.0.1';
              const sameLanAutoAllowed =
                !isRevoked &&
                store.state.preferences.autoApproveSameLan &&
                isSameSubnetIpv4(remoteAddr) &&
                (!pinCode || pinMatches);

              if (trustValid) {
                authenticatedPeer = existingTrust!;
              } else if (sameLanAutoAllowed) {
                authenticatedPeer = saveTrustedPeer({
                  peerId,
                  deviceName,
                  platform,
                  fingerprint,
                  host: remoteAddr,
                  port: hostPort || 49152,
                  durationKey: store.state.preferences.defaultTrustDuration,
                });
                addProtocolLog(
                  'IN',
                  'TLS_WIRE',
                  'same_lan_auto',
                  `Auto-approved ${deviceName} (${remoteAddr}) on same Wi-Fi/Hotspot/LAN`
                );
              } else if (pinMatches) {
                socket.write(
                  encodeControlPacket({
                    type: 'auth_result',
                    accepted: false,
                    awaitingUserApproval: true,
                    reason: 'Awaiting desktop host approval',
                  })
                );

                incomingPairingRequest = {
                  peerId,
                  peerName: deviceName,
                  platform,
                  fingerprint,
                  remoteAddress: remoteAddr,
                  pinMatched: true,
                };
                broadcastWs('host:state', getHostStateSnapshot());

                const approvedDuration = await new Promise<TrustDurationKey | null>((res) => {
                  pendingApprovalResolver = res;
                });
                incomingPairingRequest = null;
                pendingApprovalResolver = null;

                if (!approvedDuration) {
                  socket.write(
                    encodeControlPacket({
                      type: 'auth_result',
                      accepted: false,
                      reason: 'Pairing denied by desktop host',
                    })
                  );
                  broadcastWs('host:state', getHostStateSnapshot());
                  socket.destroy();
                  return;
                }

                authenticatedPeer = saveTrustedPeer({
                  peerId,
                  deviceName,
                  platform,
                  fingerprint,
                  host: remoteAddr,
                  port: hostPort || 49152,
                  durationKey: approvedDuration,
                });
              } else {
                socket.write(
                  encodeControlPacket({
                    type: 'auth_result',
                    accepted: false,
                    reason: 'Invalid or missing 6-digit PIN',
                  })
                );
                socket.destroy();
                return;
              }

              if (hostActiveSocket && hostActiveSocket !== socket) {
                const staleSocket = hostActiveSocket;
                hostActiveSocket = null;
                try {
                  if (!staleSocket.destroyed) {
                    staleSocket.write(
                      encodeControlPacket({
                        type: 'disconnect',
                        reason: `Replaced by newer session from ${authenticatedPeer.deviceName}`,
                      })
                    );
                    staleSocket.destroy();
                  }
                } catch {
                  // ignore
                }
              }

              hostActiveSocket = socket;
              hostSessionStartedAtMs = Date.now();
              hostActiveClient = {
                peerId: authenticatedPeer.peerId,
                deviceName: authenticatedPeer.deviceName,
                platform: authenticatedPeer.platform,
                remoteAddress: remoteAddr,
                connectedAtMs: hostSessionStartedAtMs,
                rttMs: 0,
              };

              socket.write(
                encodeControlPacket({
                  type: 'auth_result',
                  accepted: true,
                  trustExpiresAtMs: authenticatedPeer.expiresAtMs,
                  hostScreenSharing: hostSharingScreen,
                  hostRemoteControlReady: true,
                })
              );
              socket.write(
                encodeControlPacket({
                  type: 'active_app_status',
                  packageName: 'desktop.session',
                  appName: `${store.state.preferences.deviceName} Desktop`,
                  activityName: 'WiFiLink Control Hub',
                  controlSupport: 'SUPPORTED_NATIVE_DESKTOP',
                  controlNote: 'Remote cursor, click, scroll, keyboard & file controls active.',
                  detectedVia: 'Desktop Host',
                  updatedAtMs: Date.now(),
                })
              );
              broadcastWs('host:state', getHostStateSnapshot());
            } else if (msgType === 'ping') {
              if (!socket.destroyed) {
                socket.write(
                  encodeControlPacket({
                    type: 'pong',
                    seq: msg.seq || 0,
                    echoedSentAtMs: msg.sentAtMs || Date.now(),
                    hostScreenSharing: hostSharingScreen,
                    hostRemoteControlReady: true,
                  })
                );
              }
            } else if (msgType === 'stream_control') {
              if (!socket.destroyed) {
                socket.write(
                  encodeControlPacket({
                    type: 'stream_status',
                    active: hostSharingScreen,
                    width: hostSharingScreen ? 1280 : 0,
                    height: hostSharingScreen ? 720 : 0,
                    bitrateBps: hostSharingScreen ? 4_000_000 : 0,
                    message: hostSharingScreen ? 'Desktop screen share active' : 'Desktop session connected',
                  })
                );
              }
            } else if (msgType === 'file_list_request') {
              const rel = String(msg.relativePath || '');
              try {
                const entries = listSharedDirectory(rel);
                socket.write(
                  encodeControlPacket({
                    type: 'file_list_response',
                    relativePath: rel,
                    entries,
                    rootLabel: 'WiFiLink Desktop Shared',
                  })
                );
              } catch (err) {
                socket.write(
                  encodeControlPacket({
                    type: 'file_list_response',
                    relativePath: rel,
                    entries: [],
                    error: String(err),
                  })
                );
              }
            } else if (msgType === 'file_action_request') {
              const action = String(msg.action || '');
              const rel = String(msg.relativePath || '');
              const arg = typeof msg.argument === 'string' ? msg.argument : '';
              try {
                const target = resolveSafeSharedPath(rel);
                if (action === 'PREVIEW_TEXT' && fs.existsSync(target) && !fs.statSync(target).isDirectory()) {
                  const stat = fs.statSync(target);
                  const mime = guessMimeType(target);
                  if (mime.startsWith('image/') && stat.size <= 4 * 1024 * 1024) {
                    socket.write(
                      encodeControlPacket({
                        type: 'file_preview_response',
                        relativePath: rel,
                        fileName: path.basename(target),
                        imageBase64: fs.readFileSync(target).toString('base64'),
                        mimeType: mime,
                        sizeBytes: stat.size,
                      })
                    );
                  } else if ((mime.startsWith('text/') || mime === 'application/json') && stat.size <= 512 * 1024) {
                    socket.write(
                      encodeControlPacket({
                        type: 'file_preview_response',
                        relativePath: rel,
                        fileName: path.basename(target),
                        textPreview: fs.readFileSync(target, 'utf8'),
                        mimeType: mime,
                        sizeBytes: stat.size,
                      })
                    );
                  } else {
                    socket.write(
                      encodeControlPacket({
                        type: 'file_preview_response',
                        relativePath: rel,
                        fileName: path.basename(target),
                        mimeType: mime,
                        sizeBytes: stat.size,
                        error: 'Binary file preview not supported remotely.',
                      })
                    );
                  }
                } else if (action === 'DELETE' && target !== path.resolve(SHARED_ROOT)) {
                  fs.rmSync(target, { recursive: true, force: true });
                  const parent = rel.includes('/') ? rel.slice(0, rel.lastIndexOf('/')) : '';
                  socket.write(
                    encodeControlPacket({
                      type: 'file_list_response',
                      relativePath: parent,
                      entries: listSharedDirectory(parent),
                    })
                  );
                } else if (action === 'CREATE_FOLDER' || action === 'MKDIR') {
                  const folderName = (arg || rel).trim().replace(/[^\w.\- ]/g, '_');
                  if (folderName) {
                    const parentRel = arg ? rel : '';
                    const dirPath = resolveSafeSharedPath(parentRel ? `${parentRel}/${folderName}` : folderName);
                    fs.mkdirSync(dirPath, { recursive: true });
                    socket.write(
                      encodeControlPacket({
                        type: 'file_list_response',
                        relativePath: parentRel,
                        entries: listSharedDirectory(parentRel),
                      })
                    );
                  }
                } else if (action === 'CREATE_NOTE') {
                  let noteFileName = (arg || 'note.txt').trim().replace(/[^\w.\- ]/g, '_');
                  if (!noteFileName.includes('.')) noteFileName += '.txt';
                  const notePath = resolveSafeSharedPath(rel ? `${rel}/${noteFileName}` : noteFileName);
                  fs.writeFileSync(
                    notePath,
                    typeof msg.noteContent === 'string' ? msg.noteContent : '',
                    'utf8'
                  );
                  socket.write(
                    encodeControlPacket({
                      type: 'file_list_response',
                      relativePath: rel,
                      entries: listSharedDirectory(rel),
                    })
                  );
                } else if (action === 'RENAME' && arg.trim() && target !== path.resolve(SHARED_ROOT)) {
                  const cleanName = path.basename(arg.trim()).replace(/[^\w.\- ()]/g, '_');
                  const nextTarget = path.join(path.dirname(target), cleanName);
                  const base = path.resolve(SHARED_ROOT);
                  if (nextTarget.startsWith(base + path.sep) && !fs.existsSync(nextTarget)) {
                    fs.renameSync(target, nextTarget);
                  }
                  const parent = rel.includes('/') ? rel.slice(0, rel.lastIndexOf('/')) : '';
                  socket.write(
                    encodeControlPacket({
                      type: 'file_list_response',
                      relativePath: parent,
                      entries: listSharedDirectory(parent),
                    })
                  );
                }
              } catch {
                // ignore invalid path request from remote
              }
            } else if (msgType === 'file_download_request') {
              const rel = String(msg.relativePath || '');
              try {
                const fullPath = resolveSafeSharedPath(rel);
                if (fs.existsSync(fullPath) && !fs.statSync(fullPath).isDirectory()) {
                  const transferId = crypto.randomUUID();
                  const fileName = path.basename(fullPath);
                  const bytes = fs.readFileSync(fullPath);
                  socket.write(
                    encodeControlPacket({
                      type: 'file_transfer_start',
                      transferId,
                      fileName,
                      totalBytes: bytes.length,
                      mimeType: guessMimeType(fileName),
                    })
                  );
                  const chunkSize = 48 * 1024;
                  let chunkIndex = 0;
                  for (let off = 0; off < bytes.length; off += chunkSize) {
                    socket.write(
                      encodeControlPacket({
                        type: 'file_transfer_chunk',
                        transferId,
                        chunkIndex,
                        dataBase64: bytes.subarray(off, off + chunkSize).toString('base64'),
                      })
                    );
                    chunkIndex += 1;
                  }
                  socket.write(
                    encodeControlPacket({
                      type: 'file_transfer_complete',
                      transferId,
                      success: true,
                    })
                  );
                }
              } catch {
                // ignore
              }
            } else if (msgType === 'file_transfer_start') {
              const tid = String(msg.transferId || '');
              const fname = path.basename(String(msg.fileName || `upload-${Date.now()}`)).replace(/[^\w.\- ()]/g, '_');
              const destDir = String(msg.destinationDirPath || '');
              if (tid) {
                incomingUploads.set(tid, { fileName: fname, destinationDirPath: destDir, chunks: [] });
              }
            } else if (msgType === 'file_transfer_chunk') {
              const tid = String(msg.transferId || '');
              const tr = incomingUploads.get(tid);
              if (tr && typeof msg.dataBase64 === 'string') {
                tr.chunks.push(Buffer.from(msg.dataBase64, 'base64'));
              }
            } else if (msgType === 'file_transfer_complete') {
              const tid = String(msg.transferId || '');
              const tr = incomingUploads.get(tid);
              incomingUploads.delete(tid);
              if (tr && msg.success !== false) {
                try {
                  const targetDir = resolveSafeSharedPath(tr.destinationDirPath);
                  fs.mkdirSync(targetDir, { recursive: true });
                  const destFile = resolveSafeSharedPath(
                    tr.destinationDirPath ? `${tr.destinationDirPath}/${tr.fileName}` : tr.fileName
                  );
                  fs.writeFileSync(destFile, Buffer.concat(tr.chunks));
                  if (!socket.destroyed) {
                    socket.write(
                      encodeControlPacket({
                        type: 'file_list_response',
                        relativePath: tr.destinationDirPath,
                        entries: listSharedDirectory(tr.destinationDirPath),
                        rootLabel: 'WiFiLink Desktop Shared',
                      })
                    );
                  }
                  broadcastWs('remote:file_downloaded', { fileName: tr.fileName });
                } catch {
                  // ignore unsafe upload path
                }
              }
            } else if (msgType === 'audio_control') {
              hostStreamingAudio = Boolean(msg.enabled);
              socket.write(
                encodeControlPacket({
                  type: 'audio_status',
                  active: hostStreamingAudio,
                  source: String(msg.source || 'DEVICE_PLAYBACK'),
                  sampleRateHz: 24000,
                })
              );
              broadcastWs('host:state', getHostStateSnapshot());
            } else if (msgType === 'installed_apps_request') {
              socket.write(
                encodeControlPacket({
                  type: 'installed_apps_response',
                  apps: DESKTOP_APPS,
                })
              );
            } else if (msgType === 'launch_app_request') {
              const pkg = String(msg.packageName || '');
              const matchedApp = DESKTOP_APPS.find((a) => a.packageName === pkg);
              broadcastWs('desktop:command', {
                kind: 'switch_tab',
                tab: pkg.includes('Files') ? 'remote' : 'speed',
                fromDevice: authenticatedPeer?.deviceName || peerHello?.deviceName || 'Remote App',
                timestampMs: Date.now(),
              });
              if (matchedApp && !socket.destroyed) {
                socket.write(
                  encodeControlPacket({
                    type: 'active_app_status',
                    packageName: matchedApp.packageName,
                    appName: matchedApp.appName,
                    controlSupport: 'SUPPORTED_NATIVE_DESKTOP',
                    controlNote: `Focused ${matchedApp.appName}`,
                    detectedVia: 'Desktop Host',
                    updatedAtMs: Date.now(),
                  })
                );
              }
            } else if (msgType === 'screen_time_policy') {
              store.state.screenTimePolicy = {
                dailyLimitMinutes: Math.max(15, Math.min(720, Number(msg.dailyLimitMinutes) || 120)),
                downtimeEnabled: Boolean(msg.downtimeEnabled),
                blockedPackages: Array.isArray(msg.blockedPackages)
                  ? msg.blockedPackages.map(String)
                  : [],
              };
              store.save();
              broadcastWs('host:state', getHostStateSnapshot());
            } else if (msgType === 'input_tap') {
              const fromDevice = String(
                authenticatedPeer?.deviceName || peerHello?.deviceName || 'Android App'
              );
              const btn = Number(msg.button) === 2 ? 'right' : 'left';
              broadcastWs('desktop:command', {
                kind: 'cursor_click',
                xNorm: Math.max(0, Math.min(1, Number(msg.xNorm) || 0.5)),
                yNorm: Math.max(0, Math.min(1, Number(msg.yNorm) || 0.5)),
                button: btn,
                fromDevice,
                timestampMs: Date.now(),
              });
            } else if (msgType === 'input_move') {
              const fromDevice = String(
                authenticatedPeer?.deviceName || peerHello?.deviceName || 'Android App'
              );
              broadcastWs('desktop:command', {
                kind: 'cursor_move',
                xNorm: Math.max(0, Math.min(1, Number(msg.xNorm) || 0.5)),
                yNorm: Math.max(0, Math.min(1, Number(msg.yNorm) || 0.5)),
                fromDevice,
                timestampMs: Date.now(),
              });
            } else if (msgType === 'input_drag') {
              const fromDevice = String(
                authenticatedPeer?.deviceName || peerHello?.deviceName || 'Android App'
              );
              const dy = (Number(msg.startYNorm) - Number(msg.endYNorm)) * 420;
              broadcastWs('desktop:command', {
                kind: 'scroll',
                deltaY: Math.round(dy),
                fromDevice,
                timestampMs: Date.now(),
              });
            } else if (msgType === 'input_scroll') {
              const fromDevice = String(
                authenticatedPeer?.deviceName || peerHello?.deviceName || 'Android App'
              );
              const dy = Math.round((Number(msg.deltaYNorm) || 0) * -450);
              broadcastWs('desktop:command', {
                kind: 'scroll',
                deltaY: dy || 120,
                fromDevice,
                timestampMs: Date.now(),
              });
            } else if (msgType === 'input_text') {
              const fromDevice = String(
                authenticatedPeer?.deviceName || peerHello?.deviceName || 'Android App'
              );
              broadcastWs('desktop:command', {
                kind: 'key_text',
                text: String(msg.text || ''),
                fromDevice,
                timestampMs: Date.now(),
              });
            } else if (msgType === 'input_key') {
              const fromDevice = String(
                authenticatedPeer?.deviceName || peerHello?.deviceName || 'Android App'
              );
              const kc = Number(msg.keyCode) || 0;
              const mappedKey =
                kc === 67 ? 'BACKSPACE' : kc === 66 ? 'ENTER' : kc === 61 ? 'TAB' : kc === 111 || kc === 4 ? 'ESCAPE' : 'SPACE';
              broadcastWs('desktop:command', {
                kind: 'special_key',
                key: mappedKey,
                fromDevice,
                timestampMs: Date.now(),
              });
            } else if (msgType === 'input_system') {
              const fromDevice = String(
                authenticatedPeer?.deviceName || peerHello?.deviceName || 'Android App'
              );
              const action = String(msg.action || '');
              if (action === 'HOME') {
                broadcastWs('desktop:command', {
                  kind: 'switch_tab',
                  tab: 'remote',
                  fromDevice,
                  timestampMs: Date.now(),
                });
              } else if (action === 'BACK') {
                broadcastWs('desktop:command', {
                  kind: 'special_key',
                  key: 'ESCAPE',
                  fromDevice,
                  timestampMs: Date.now(),
                });
              }
            } else if (msgType === 'disconnect') {
              socket.destroy();
            }
          }
        });

        socket.on('close', () => {
          incomingUploads.clear();
          if (incomingPairingRequest && pendingApprovalResolver) {
            const resolver = pendingApprovalResolver;
            pendingApprovalResolver = null;
            incomingPairingRequest = null;
            resolver(null);
            broadcastWs('host:state', getHostStateSnapshot());
          }
          if (hostActiveSocket === socket) {
            if (hostActiveClient && hostSessionStartedAtMs) {
              recordConnectionHistory({
                peerId: hostActiveClient.peerId,
                peerName: hostActiveClient.deviceName,
                platform: hostActiveClient.platform,
                host: hostActiveClient.remoteAddress,
                port: hostPort || 49152,
                sessionRole: 'HOST',
                startedAtMs: hostSessionStartedAtMs,
                endedAtMs: Date.now(),
                outcome: 'Peer disconnected',
              });
            }
            hostActiveSocket = null;
            hostActiveClient = null;
            hostSessionStartedAtMs = null;
            broadcastWs('host:state', getHostStateSnapshot());
          }
        });

        socket.on('error', () => {
          socket.destroy();
        });
      }
    );

    const bindPort = (portToTry: number) => {
      server.once('error', (err: NodeJS.ErrnoException) => {
        if (err.code === 'EADDRINUSE' && portToTry === 49152) {
          bindPort(0);
        } else {
          reject(err);
        }
      });

      server.listen(portToTry, '0.0.0.0', () => {
        const addr = server.address();
        hostTlsServer = server;
        hostDiscoverable = true;
        hostPort = typeof addr === 'object' && addr ? addr.port : portToTry;
        addProtocolLog('OUT', 'TLS_WIRE', 'host_started', `Listening on TLS port ${hostPort}`);
        broadcastWs('host:state', getHostStateSnapshot());
        resolve(hostPort);
      });
    };

    bindPort(49152);
  });
}

function setControllerState(next: RemoteConnectionState) {
  if (next.status === 'ERROR') {
    lastControllerErrorAtMs = Date.now();
  }
  controllerState = next;
  broadcastWs('remote:state', controllerState);
}

function disconnectController(reason = 'User disconnected') {
  if (pendingPinResolver) {
    const resolvePin = pendingPinResolver;
    pendingPinResolver = null;
    resolvePin(null);
  }
  if (controllerTlsSocket) {
    const oldSock = controllerTlsSocket;
    controllerTlsSocket = null;
    try {
      oldSock.write(encodeControlPacket({ type: 'disconnect', reason }));
      oldSock.destroy();
    } catch {
      // ignore
    }
  }
  if (controllerTargetPeer && controllerSessionStartedAtMs) {
    recordConnectionHistory({
      peerId: controllerTargetPeer.peerId,
      peerName: controllerTargetPeer.deviceName,
      platform: controllerTargetPeer.platform,
      host: controllerTargetPeer.host,
      port: controllerTargetPeer.port,
      sessionRole: 'CONTROLLER',
      startedAtMs: controllerSessionStartedAtMs,
      endedAtMs: Date.now(),
      outcome: reason,
    });
  }
  controllerSessionStartedAtMs = null;
  controllerTargetPeer = null;
  setControllerState({ status: 'IDLE' });
}

function connectToRemotePeer(target: {
  peerId: string;
  deviceName: string;
  platform: DevicePlatform;
  host: string;
  port: number;
  fingerprint?: string;
  pin?: string;
  durationKey: TrustDurationKey;
}) {
  // Never tear down an already healthy or connecting session for the exact same peer unless a PIN was manually submitted
  if (
    !target.pin &&
    controllerTlsSocket &&
    !controllerTlsSocket.destroyed &&
    controllerTargetPeer &&
    (controllerState.status === 'CONNECTED' || controllerState.status === 'CONNECTING') &&
    controllerTargetPeer.host === target.host &&
    controllerTargetPeer.port === target.port
  ) {
    return;
  }

  disconnectController('Switching peer');

  // Check if target is a browser-connected WebSocket Mobile Peer first
  const wsPeer = wsMobilePeers.get(target.peerId);
  if (wsPeer && wsPeer.ws.readyState === WebSocket.OPEN) {
    controllerTargetPeer = {
      peerId: wsPeer.peer.peerId,
      deviceName: wsPeer.peer.deviceName,
      platform: wsPeer.peer.platform,
      host: wsPeer.peer.host,
      port: wsPeer.peer.port,
      fingerprint: wsPeer.peer.fingerprint,
      pin: target.pin,
      durationKey: target.durationKey,
    };
    controllerSessionStartedAtMs = Date.now();
    saveTrustedPeer({
      peerId: wsPeer.peer.peerId,
      deviceName: wsPeer.peer.deviceName,
      platform: wsPeer.peer.platform,
      fingerprint: wsPeer.peer.fingerprint,
      host: wsPeer.peer.host,
      port: wsPeer.peer.port,
      durationKey: target.durationKey,
    });
    const metrics: SessionMetrics = {
      peerId: wsPeer.peer.peerId,
      peerName: wsPeer.peer.deviceName,
      peerPlatform: wsPeer.peer.platform,
      peerFingerprint: wsPeer.peer.fingerprint,
      host: wsPeer.peer.host,
      port: wsPeer.peer.port,
      rttMs: 4,
      fps: 30,
      bitrateKbps: 3800,
      streamWidth: 1080,
      streamHeight: 1920,
      tlsProtocol: 'WSS / TLSv1.3',
      isScreenReceiving: true,
      remoteInputReady: true,
      batteryPercent: 88,
      activeAppName: 'WiFiLink Device',
    };
    setControllerState({ status: 'CONNECTED', metrics });
    addProtocolLog('OUT', 'WS_RELAY', 'session_connected', `Paired with ${wsPeer.peer.deviceName}`);
    return;
  }

  // Otherwise perform real TLS WireProtocol connection to Android APK or Python Desktop Host
  controllerTargetPeer = {
    peerId: target.peerId,
    deviceName: target.deviceName,
    platform: target.platform,
    host: target.host,
    port: target.port,
    fingerprint: target.fingerprint || '',
    pin: target.pin,
    durationKey: target.durationKey,
  };

  setControllerState({
    status: 'CONNECTING',
    peerName: target.deviceName,
    host: target.host,
    attempt: 1,
  });

  const socket = tls.connect(
    {
      host: target.host,
      port: target.port,
      key: identity.keyPem,
      cert: identity.certPem,
      rejectUnauthorized: false,
      minVersion: 'TLSv1.2',
    },
    () => {
      socket.setNoDelay(true);
      socket.setKeepAlive(true, 3000);
      socket.setTimeout(8000);
      const clientNonce = crypto.randomBytes(16).toString('hex');
      const helloMsg = {
        type: 'hello',
        peerId: identity.peerId,
        deviceName: store.state.preferences.deviceName,
        platform: 'DESKTOP',
        fingerprint: identity.fingerprint,
        nonce: clientNonce,
        protocolVersion: 1,
      };
      socket.write(encodeControlPacket(helloMsg));
      addProtocolLog('OUT', 'TLS_WIRE', 'hello', `Connecting to ${target.host}:${target.port}`);
    }
  );

  controllerTlsSocket = socket;
  const decoder = new WirePacketDecoder();
  let remotePeerId = target.peerId;
  let remotePeerName = target.deviceName;
  let remotePlatform = target.platform;
  let remoteFingerprint = target.fingerprint || '';

  const incomingTransfers = new Map<string, { fileName: string; chunks: Buffer[] }>();
  const heartbeatTimer = setInterval(() => {
    if (controllerTlsSocket === socket && !socket.destroyed && controllerState.status === 'CONNECTED') {
      try {
        socket.write(encodeControlPacket({ type: 'ping', seq: Date.now(), sentAtMs: Date.now() }));
      } catch {
        // ignore
      }
    }
  }, 1500);

  socket.on('timeout', () => {
    if (controllerTlsSocket === socket && controllerState.status !== 'CONNECTED') {
      addProtocolLog('IN', 'TLS_WIRE', 'handshake_timeout', `No response from ${target.host}:${target.port}`);
      setControllerState({
        status: 'ERROR',
        message: `Handshake timed out connecting to ${target.host}:${target.port}`,
      });
      socket.destroy();
    }
  });

  socket.on('data', async (chunk) => {
    let packets;
    try {
      packets = decoder.push(chunk);
    } catch (err) {
      if (controllerTlsSocket === socket) {
        setControllerState({ status: 'ERROR', message: String(err) });
      }
      socket.destroy();
      return;
    }

    for (const pkt of packets) {
      if (pkt.kind === 'video') {
        broadcastWs('remote:video', {
          width: pkt.width,
          height: pkt.height,
          rotation: pkt.rotation,
          bytes: pkt.data.length,
          base64: pkt.data.toString('base64'),
        });
        continue;
      }

      if (pkt.kind === 'audio') {
        broadcastWs('remote:audio_frame', {
          sampleRateHz: pkt.sampleRateHz,
          channels: pkt.channels,
          pcmBase64: pkt.data.toString('base64'),
        });
        continue;
      }

      if (pkt.kind !== 'control') continue;
      const msg = pkt.message;
      const msgType = String(msg.type || '');
      addProtocolLog('IN', 'TLS_WIRE', msgType, JSON.stringify(msg).slice(0, 140));

      if (msgType === 'hello') {
        remotePeerId = String(msg.peerId || remotePeerId);
        if (remotePeerId === identity.peerId) {
          addProtocolLog('IN', 'TLS_WIRE', 'self_loop_abort', 'Ignored loopback connection to own local Host');
          controllerTlsSocket = null;
          controllerTargetPeer = null;
          setControllerState({ status: 'IDLE' });
          socket.destroy();
          return;
        }
        remotePeerName = String(msg.deviceName || remotePeerName);
        remotePlatform = (String(msg.platform || remotePlatform) as DevicePlatform);
        remoteFingerprint = String(msg.fingerprint || remoteFingerprint);
        const hostNonce = String(msg.nonce || '');
        const sig = signNonceWithIdentity(identity.keyPem, hostNonce);

        lastPairingTarget = {
          peerId: remotePeerId,
          deviceName: remotePeerName,
          platform: remotePlatform,
          host: target.host,
          port: target.port,
          fingerprint: remoteFingerprint,
          durationKey: controllerTargetPeer?.durationKey || target.durationKey,
        };

        // Always send auth_proof immediately (matching Wifi_link WiFiLinkClient.kt)
        // so Host auto-trust / same-LAN auto-accept completes without stalling for PIN.
        if (!socket.destroyed) {
          socket.write(
            encodeControlPacket({
              type: 'auth_proof',
              peerId: identity.peerId,
              signatureBase64: sig,
              pinCode: target.pin || null,
            })
          );
          addProtocolLog(
            'OUT',
            'TLS_WIRE',
            'auth_proof',
            target.pin ? `Sending ECDSA proof + 6-digit PIN to ${remotePeerName}` : `Sending ECDSA zero-PIN proof to ${remotePeerName}`
          );
        }
      } else if (msgType === 'auth_result') {
        socket.setTimeout(0);
        if (msg.awaitingUserApproval) {
          setControllerState({
            status: 'AWAITING_APPROVAL',
            peerName: remotePeerName,
            fingerprint: remoteFingerprint,
          });
          continue;
        }
        if (!msg.accepted) {
          const reason = String(msg.reason || 'Authentication rejected by remote host');
          if (!target.pin) {
            setControllerState({
              status: 'PAIRING_REQUIRED',
              peerId: remotePeerId,
              peerName: remotePeerName,
              host: target.host,
              port: target.port,
              fingerprint: remoteFingerprint,
              platform: remotePlatform,
            });
          } else {
            setControllerState({
              status: 'ERROR',
              message: reason,
            });
          }
          socket.destroy();
          return;
        }

        controllerSessionStartedAtMs = Date.now();
        saveTrustedPeer({
          peerId: remotePeerId,
          deviceName: remotePeerName,
          platform: remotePlatform,
          fingerprint: remoteFingerprint,
          host: target.host,
          port: target.port,
          durationKey: controllerTargetPeer?.durationKey || store.state.preferences.defaultTrustDuration,
        });

        socket.write(encodeControlPacket({ type: 'stream_control', requestKeyframe: true }));
        socket.write(encodeControlPacket({ type: 'file_list_request', relativePath: '' }));
        socket.write(encodeControlPacket({ type: 'installed_apps_request' }));
        socket.write(encodeControlPacket({ type: 'ping', seq: Date.now(), sentAtMs: Date.now() }));

        setControllerState({
          status: 'CONNECTED',
          metrics: {
            peerId: remotePeerId,
            peerName: remotePeerName,
            peerPlatform: remotePlatform,
            peerFingerprint: remoteFingerprint,
            host: target.host,
            port: target.port,
            rttMs: 12,
            fps: msg.hostScreenSharing ? 30 : 0,
            bitrateKbps: msg.hostScreenSharing ? 4000 : 0,
            streamWidth: 1280,
            streamHeight: 720,
            tlsProtocol: socket.getProtocol() || 'TLSv1.3',
            isScreenReceiving: Boolean(msg.hostScreenSharing),
            remoteInputReady: Boolean(msg.hostRemoteControlReady),
            batteryPercent: typeof msg.batteryPercent === 'number' ? msg.batteryPercent : null,
            activeAppName: null,
          },
        });
      } else if (msgType === 'stream_status' && controllerState.status === 'CONNECTED') {
        setControllerState({
          status: 'CONNECTED',
          metrics: {
            ...controllerState.metrics,
            isScreenReceiving: Boolean(msg.active),
            streamWidth:
              typeof msg.width === 'number' && msg.width > 0
                ? msg.width
                : controllerState.metrics.streamWidth,
            streamHeight:
              typeof msg.height === 'number' && msg.height > 0
                ? msg.height
                : controllerState.metrics.streamHeight,
          },
        });
      } else if (msgType === 'file_list_response') {
        broadcastWs('remote:file_list', msg);
      } else if (msgType === 'file_preview_response') {
        broadcastWs('remote:file_preview', msg);
      } else if (msgType === 'file_transfer_start') {
        const tid = String(msg.transferId || '');
        const fname = path.basename(String(msg.fileName || `remote-${Date.now()}`));
        if (tid) incomingTransfers.set(tid, { fileName: fname, chunks: [] });
      } else if (msgType === 'file_transfer_chunk') {
        const tid = String(msg.transferId || '');
        const tr = incomingTransfers.get(tid);
        if (tr && typeof msg.dataBase64 === 'string') {
          tr.chunks.push(Buffer.from(msg.dataBase64, 'base64'));
        }
      } else if (msgType === 'file_transfer_complete') {
        const tid = String(msg.transferId || '');
        const tr = incomingTransfers.get(tid);
        incomingTransfers.delete(tid);
        if (tr && msg.success) {
          const dest = resolveSafeSharedPath(tr.fileName);
          fs.writeFileSync(dest, Buffer.concat(tr.chunks));
          broadcastWs('remote:file_downloaded', { fileName: tr.fileName });
        }
      } else if (msgType === 'installed_apps_response') {
        broadcastWs('remote:apps', msg.apps || []);
      } else if (msgType === 'active_app_status' && controllerState.status === 'CONNECTED') {
        setControllerState({
          status: 'CONNECTED',
          metrics: {
            ...controllerState.metrics,
            activeAppName: String(msg.appName || msg.packageName || ''),
          },
        });
      } else if (msgType === 'audio_status') {
        broadcastWs('remote:audio_status', msg);
      } else if (msgType === 'pong' && controllerState.status === 'CONNECTED') {
        const rtt = Math.max(1, Date.now() - Number(msg.echoedSentAtMs || Date.now()));
        setControllerState({
          status: 'CONNECTED',
          metrics: {
            ...controllerState.metrics,
            rttMs: rtt,
            isScreenReceiving: Boolean(msg.hostScreenSharing),
            remoteInputReady: Boolean(msg.hostRemoteControlReady),
            batteryPercent:
              typeof msg.batteryPercent === 'number'
                ? msg.batteryPercent
                : controllerState.metrics.batteryPercent,
          },
        });
      } else if (msgType === 'disconnect') {
        const reason = String(msg.reason || 'Remote closed connection');
        if (msg.revoked) {
          const rec = store.state.trustedPeers.find((t) => t.peerId === remotePeerId);
          if (rec) {
            rec.isRevoked = true;
            store.save();
            broadcastWs('trusted:updated', store.state.trustedPeers);
          }
          controllerTlsSocket = null;
          setControllerState({ status: 'ERROR', message: reason });
          socket.destroy();
          return;
        }
        disconnectController(reason);
        return;
      }
    }
  });

  socket.on('error', (err) => {
    addProtocolLog('IN', 'TLS_WIRE', 'socket_error', err.message);
    if (pendingPinResolver) {
      const resolvePin = pendingPinResolver;
      pendingPinResolver = null;
      resolvePin(null);
    }
    if (controllerTlsSocket === socket) {
      setControllerState({
        status: 'ERROR',
        message: `Unable to reach ${target.host}:${target.port} (${err.message})`,
      });
    }
  });

  socket.on('close', () => {
    clearInterval(heartbeatTimer);
    if (pendingPinResolver) {
      const resolvePin = pendingPinResolver;
      pendingPinResolver = null;
      resolvePin(null);
    }
    if (controllerTlsSocket === socket) {
      controllerTlsSocket = null;
      if (controllerState.status === 'CONNECTED') {
        disconnectController('Remote closed connection');
      } else if (
        controllerState.status === 'CONNECTING' ||
        controllerState.status === 'AWAITING_APPROVAL'
      ) {
        setControllerState({
          status: 'ERROR',
          message: `Connection closed by ${target.host}:${target.port}`,
        });
      }
    }
  });
}

const uploadStorage = multer.diskStorage({
  destination: (req, _file, cb) => {
    try {
      const rel = typeof req.query.dir === 'string' ? req.query.dir : '';
      const dest = resolveSafeSharedPath(rel);
      fs.mkdirSync(dest, { recursive: true });
      cb(null, dest);
    } catch (err) {
      cb(err instanceof Error ? err : new Error(String(err)), '');
    }
  },
  filename: (_req, file, cb) => {
    const base = path.basename(file.originalname).replace(/[^\w.\- ()]/g, '_');
    cb(null, base || `upload-${Date.now()}`);
  },
});
const upload = multer({ storage: uploadStorage, limits: { fileSize: 100 * 1024 * 1024 } });

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '5mb' }));

  const recordingStorage = multer.diskStorage({
    destination: (_req, _file, cb) => {
      fs.mkdirSync(RECORDINGS_DIR, { recursive: true });
      cb(null, RECORDINGS_DIR);
    },
    filename: (_req, file, cb) => {
      const base = path.basename(file.originalname).replace(/[^\w.\- ()]/g, '_');
      cb(null, base || `recording-${Date.now()}.webm`);
    },
  });
  const recordingUpload = multer({
    storage: recordingStorage,
    limits: { fileSize: 50 * 1024 * 1024 },
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, timestamp: Date.now() });
  });

  app.get('/api/network', async (_req, res) => {
    const lan = getLocalLanIp();
    let isInternetAvailable = false;
    try {
      const controller = new AbortController();
      const t = setTimeout(() => controller.abort(), 2500);
      const probe = await fetch('https://speed.cloudflare.com/__down?bytes=0', {
        signal: controller.signal,
      });
      clearTimeout(t);
      isInternetAvailable = probe.ok || probe.status === 200;
    } catch {
      isInternetAvailable = false;
    }

    const kindLabel =
      lan.connectionKind === 'MOBILE_HOTSPOT'
        ? 'Mobile Hotspot'
        : lan.connectionKind === 'WIFI'
        ? 'Wi-Fi'
        : lan.connectionKind === 'USB_TETHER'
        ? 'USB Tether'
        : lan.connectionKind === 'ETHERNET_LAN'
        ? 'Ethernet LAN'
        : 'Local';

    res.json({
      isInternetAvailable,
      isValidatedInternet: isInternetAvailable,
      isWifiOrLanConnected: Boolean(lan.ip),
      hotspotDetected: lan.hotspotDetected,
      connectionKind: lan.connectionKind,
      transportLabel: lan.interfaceName ? `${kindLabel} · ${lan.interfaceName}` : 'Loopback / Local',
      localIpv4: lan.ip || '127.0.0.1',
      subnetBroadcast: lan.subnetBroadcast,
      interfaceName: lan.interfaceName,
      hostname: os.hostname(),
      platform: os.platform(),
      arch: os.arch(),
      uptimeSeconds: Math.floor(os.uptime()),
      dnsServers: dns.getServers(),
      interfaces: lan.interfaces,
    });
  });

  app.post('/api/lan/rescan', async (_req, res) => {
    lanDiscovery.broadcastProbeAndBeacon();
    await new Promise((r) => setTimeout(r, 420));
    if (getDiscoveredPeersList().length === 0) {
      await lanDiscovery.sweepSubnetTlsPeers();
    }
    const peers = getDiscoveredPeersList();
    broadcastWs('peers:updated', peers);
    maybeAutoConnectTrustedLanPeer(peers);
    res.json({ peers });
  });

  app.post('/api/network/probe', (req, res) => {
    const host = String(req.body?.host || '').trim();
    const port = Number(req.body?.port || 49152);
    if (!host || !Number.isInteger(port) || port < 1 || port > 65535) {
      res.status(400).json({ error: 'Valid host/IP and port required.' });
      return;
    }
    const startedAt = performance.now();
    const sock = net.createConnection({ host, port });
    let finished = false;
    const finish = (reachable: boolean, error?: string) => {
      if (finished) return;
      finished = true;
      sock.destroy();
      const rttMs = reachable ? Math.max(1, Math.round(performance.now() - startedAt)) : null;
      addProtocolLog(
        'OUT',
        'UDP_LAN',
        'tcp_probe',
        `${host}:${port} -> ${reachable ? `OPEN (${rttMs} ms)` : `UNREACHABLE (${error || 'closed'})`}`
      );
      res.json({ host, port, reachable, rttMs, error });
    };

    sock.setTimeout(2500);
    sock.once('connect', () => finish(true));
    sock.once('timeout', () => finish(false, 'Timed out after 2500ms'));
    sock.once('error', (err) => finish(false, err.message));
  });

  app.delete('/api/protocol-logs', (_req, res) => {
    protocolLogs.length = 0;
    broadcastWs('protocol:logs_cleared', []);
    res.json({ ok: true });
  });

  app.get('/api/bootstrap', (_req, res) => {
    const lan = getLocalLanIp();
    res.json({
      identity: {
        peerId: identity.peerId,
        fingerprint: identity.fingerprint,
        deviceName: store.state.preferences.deviceName,
      },
      user: store.state.activeSession,
      preferences: store.state.preferences,
      speedHistory: store.state.speedHistory,
      trustedPeers: store.state.trustedPeers,
      connectionHistory: store.state.connectionHistory,
      screenTimePolicy: store.state.screenTimePolicy,
      hostState: getHostStateSnapshot(),
      controllerState,
      discoveredPeers: getDiscoveredPeersList(),
      desktopApps: DESKTOP_APPS,
      recordings: listRecordings(),
      protocolLogs,
      localIpv4: lan.ip || '127.0.0.1',
      anytimeMobile: getAnytimeMobileStateSnapshot(),
    });
  });

  // --- Auth Endpoints (Matching AuthSecurityManager.kt & AuthRepository.kt) ---
  app.post('/api/auth/register-normal', (req, res) => {
    const username = String(req.body?.username || '').trim();
    const password = String(req.body?.password || '');
    if (username.length < 3 || password.length < 6) {
      res.status(400).json({ error: 'Username (min 3 chars) and password (min 6 chars) required.' });
      return;
    }
    if (store.state.accounts.some((a) => a.username.toLowerCase() === username.toLowerCase())) {
      res.status(409).json({ error: 'An account with that username already exists.' });
      return;
    }
    const { saltB64, hashB64 } = hashPassword(password);
    const createdAtMs = Date.now();
    store.state.accounts.push({ username, role: 'NORMAL', saltB64, hashB64, createdAtMs });
    store.state.activeSession = { username, role: 'NORMAL', createdAtMs, isLocalOnly: true };
    store.save();
    res.status(201).json({ user: store.state.activeSession });
  });

  app.post('/api/auth/login-normal', (req, res) => {
    const username = String(req.body?.username || '').trim();
    const password = String(req.body?.password || '');
    const acct = store.state.accounts.find(
      (a) => a.username.toLowerCase() === username.toLowerCase()
    );
    if (!acct || acct.role !== 'NORMAL' || !verifyPassword(password, acct.saltB64, acct.hashB64)) {
      res.status(401).json({ error: 'Invalid Normal Account credentials.' });
      return;
    }
    store.state.activeSession = {
      username: acct.username,
      role: 'NORMAL',
      createdAtMs: acct.createdAtMs,
      isLocalOnly: true,
    };
    store.save();
    res.json({ user: store.state.activeSession });
  });

  app.post('/api/auth/validate-activation', (req, res) => {
    const code = String(req.body?.activationCode || '');
    res.json({ valid: verifyActivationCode(code) });
  });

  app.post('/api/auth/register-advanced', (req, res) => {
    const activationCode = String(req.body?.activationCode || '');
    const username = String(req.body?.username || '').trim();
    const password = String(req.body?.password || '');
    if (!verifyActivationCode(activationCode)) {
      res.status(403).json({ error: 'Invalid Advanced activation code.' });
      return;
    }
    if (username.length < 3 || password.length < 6) {
      res.status(400).json({ error: 'Username (min 3 chars) and password (min 6 chars) required.' });
      return;
    }
    if (store.state.accounts.some((a) => a.username.toLowerCase() === username.toLowerCase())) {
      res.status(409).json({ error: 'An account with that username already exists.' });
      return;
    }
    const { saltB64, hashB64 } = hashPassword(password);
    const createdAtMs = Date.now();
    store.state.accounts.push({ username, role: 'ADVANCED', saltB64, hashB64, createdAtMs });
    store.state.activeSession = { username, role: 'ADVANCED', createdAtMs, isLocalOnly: true };
    store.save();
    res.status(201).json({ user: store.state.activeSession });
  });

  app.post('/api/auth/login-advanced', (req, res) => {
    const username = String(req.body?.username || '').trim();
    const password = String(req.body?.password || '');
    const acct = store.state.accounts.find(
      (a) => a.username.toLowerCase() === username.toLowerCase()
    );
    if (!acct || acct.role !== 'ADVANCED' || !verifyPassword(password, acct.saltB64, acct.hashB64)) {
      res.status(401).json({ error: 'Invalid Advanced Account credentials.' });
      return;
    }
    store.state.activeSession = {
      username: acct.username,
      role: 'ADVANCED',
      createdAtMs: acct.createdAtMs,
      isLocalOnly: true,
    };
    store.save();
    res.json({ user: store.state.activeSession });
  });

  app.post('/api/auth/logout', (_req, res) => {
    disconnectController('Signed out');
    stopHostTlsServer('Signed out');
    store.state.activeSession = null;
    store.save();
    res.json({ ok: true });
  });

  // --- Speed Test Endpoints ---
  app.get('/api/speed/ping', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.status(200).json({ ts: Date.now() });
  });

  const downloadChunk = crypto.randomBytes(1024 * 1024); // 1 MB buffer
  app.get('/api/speed/down', (req, res) => {
    const requested = Math.min(16 * 1024 * 1024, Math.max(1024, Number(req.query.bytes) || 4 * 1024 * 1024));
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Content-Type', 'application/octet-stream');
    res.setHeader('Content-Length', String(requested));
    let remaining = requested;
    const writeNext = () => {
      while (remaining > 0) {
        const size = Math.min(remaining, downloadChunk.length);
        const ok = res.write(downloadChunk.subarray(0, size));
        remaining -= size;
        if (!ok) {
          res.once('drain', writeNext);
          return;
        }
      }
      res.end();
    };
    writeNext();
  });

  app.post('/api/speed/up', (req, res) => {
    let bytesReceived = 0;
    req.on('data', (chunk: Buffer) => {
      bytesReceived += chunk.length;
    });
    req.on('end', () => {
      res.json({ bytesReceived, ts: Date.now() });
    });
  });

  // Cloudflare proxy speed endpoints so browser avoids CORS when measuring real WAN throughput
  app.get('/api/speed/cf-down', async (req, res) => {
    const bytes = Math.min(12_000_000, Math.max(0, Number(req.query.bytes) || 0));
    try {
      const upstream = await fetch(`https://speed.cloudflare.com/__down?bytes=${bytes}`);
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('Content-Type', 'application/octet-stream');
      if (!upstream.body) {
        res.status(200).end();
        return;
      }
      const buf = Buffer.from(await upstream.arrayBuffer());
      res.status(200).send(buf);
    } catch (err) {
      res.status(502).json({ error: err instanceof Error ? err.message : 'Upstream probe failed' });
    }
  });

  app.post('/api/speed/cf-up', async (req, res) => {
    const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => chunks.push(c));
    req.on('end', async () => {
      try {
        const body = Buffer.concat(chunks);
        const upstream = await fetch('https://speed.cloudflare.com/__up', {
          method: 'POST',
          body,
        });
        res.status(upstream.ok ? 200 : 502).json({ ok: upstream.ok, bytes: body.length });
      } catch (err) {
        res.status(502).json({ error: err instanceof Error ? err.message : 'Upload probe failed' });
      }
    });
  });

  app.post('/api/speed/history', (req, res) => {
    const user = store.state.activeSession;
    if (!user) {
      res.status(401).json({ error: 'Sign in required to save speed history.' });
      return;
    }
    const rec: SpeedTestRecord = {
      id: crypto.randomUUID(),
      username: user.username,
      downloadMbps: Number(req.body?.downloadMbps) || 0,
      uploadMbps: Number(req.body?.uploadMbps) || 0,
      pingMs: Number(req.body?.pingMs) || 0,
      jitterMs: Number(req.body?.jitterMs) || 0,
      transportLabel: String(req.body?.transportLabel || 'LAN / Wi-Fi'),
      endpointLabel: String(req.body?.endpointLabel || 'speed.cloudflare.com'),
      measuredAtMs: Date.now(),
    };
    store.state.speedHistory.unshift(rec);
    if (store.state.speedHistory.length > 200) store.state.speedHistory.pop();
    store.save();
    res.status(201).json(rec);
  });

  app.delete('/api/speed/history/:id', (req, res) => {
    store.state.speedHistory = store.state.speedHistory.filter((s) => s.id !== req.params.id);
    store.save();
    res.json({ ok: true });
  });

  app.delete('/api/speed/history', (_req, res) => {
    const user = store.state.activeSession;
    if (user) {
      store.state.speedHistory = store.state.speedHistory.filter((s) => s.username !== user.username);
    } else {
      store.state.speedHistory = [];
    }
    store.save();
    res.json({ ok: true });
  });

  // --- Preferences, Trust, and History ---
  app.patch('/api/preferences', (req, res) => {
    const next = req.body as Partial<DesktopPreferences>;
    store.state.preferences = { ...store.state.preferences, ...next };
    if (typeof next.autoApproveSameLan === 'boolean') {
      store.state.anytimeMobile.autoApproveSameLan = next.autoApproveSameLan;
      broadcastWs('anytime:state', getAnytimeMobileStateSnapshot());
    }
    store.save();
    if (next.autoHostOnLan && !hostDiscoverable) {
      startHostTlsServer().catch(() => {});
    }
    if (next.autoReconnectTrusted || next.autoApproveSameLan) {
      lanDiscovery.broadcastProbeAndBeacon();
      maybeAutoConnectTrustedLanPeer(getDiscoveredPeersList());
    }
    res.json(store.state.preferences);
  });

  app.post('/api/trusted/:peerId/duration', (req, res) => {
    const durationKey = req.body?.durationKey as TrustDurationKey;
    const peer = store.state.trustedPeers.find((t) => t.peerId === req.params.peerId);
    if (!peer || !(durationKey in TRUST_DURATIONS_MS)) {
      res.status(404).json({ error: 'Peer not found' });
      return;
    }
    const ttl = TRUST_DURATIONS_MS[durationKey];
    const now = Date.now();
    peer.durationKey = durationKey;
    peer.trustedAtMs = now;
    peer.expiresAtMs = ttl !== null ? now + ttl : null;
    peer.isRevoked = false;
    store.save();
    res.json(store.state.trustedPeers);
  });

  app.post('/api/trusted/:peerId/revoke', (req, res) => {
    const peer = store.state.trustedPeers.find((t) => t.peerId === req.params.peerId);
    if (peer) {
      peer.isRevoked = true;
      store.save();
    }
    if (hostActiveClient?.peerId === req.params.peerId && hostActiveSocket && !hostActiveSocket.destroyed) {
      try {
        hostActiveSocket.write(
          encodeControlPacket({
            type: 'disconnect',
            reason: 'Trust access revoked by Host',
            revoked: true,
          })
        );
        hostActiveSocket.destroy();
      } catch {
        // ignore
      }
    }
    if (controllerTargetPeer?.peerId === req.params.peerId) {
      disconnectController('Trust revoked');
    }
    res.json(store.state.trustedPeers);
  });

  app.delete('/api/trusted/:peerId', (req, res) => {
    store.state.trustedPeers = store.state.trustedPeers.filter((t) => t.peerId !== req.params.peerId);
    store.save();
    res.json(store.state.trustedPeers);
  });

  app.delete('/api/connections/history', (_req, res) => {
    store.state.connectionHistory = [];
    store.save();
    res.json({ ok: true });
  });

  app.post('/api/screentime', (req, res) => {
    const policy = req.body as ScreenTimePolicy;
    store.state.screenTimePolicy = {
      dailyLimitMinutes: Math.max(15, Math.min(720, Number(policy.dailyLimitMinutes) || 120)),
      downtimeEnabled: Boolean(policy.downtimeEnabled),
      blockedPackages: Array.isArray(policy.blockedPackages) ? policy.blockedPackages : [],
    };
    store.save();
    if (controllerTlsSocket) {
      controllerTlsSocket.write(
        encodeControlPacket({ type: 'screen_time_policy', ...store.state.screenTimePolicy })
      );
    }
    res.json(store.state.screenTimePolicy);
  });

  // --- Shared Files (Local Root + Remote Relay) ---
  app.get('/api/files/list', (req, res) => {
    try {
      const rel = String(req.query.path || '');
      const entries = listSharedDirectory(rel);
      res.json({ relativePath: rel, entries, rootLabel: '~/.wifilink/shared' });
    } catch (err) {
      res.status(400).json({ error: String(err) });
    }
  });

  app.post('/api/files/folder', (req, res) => {
    try {
      const parentRel = String(req.body?.relativePath ?? req.body?.parentPath ?? '');
      const name = String(req.body?.name || '').trim().replace(/[^\w.\- ]/g, '_');
      if (!name) {
        res.status(400).json({ error: 'Folder name required' });
        return;
      }
      const target = resolveSafeSharedPath(parentRel ? `${parentRel}/${name}` : name);
      fs.mkdirSync(target, { recursive: true });
      res.json({ entries: listSharedDirectory(parentRel) });
    } catch (err) {
      res.status(400).json({ error: String(err) });
    }
  });

  app.post('/api/files/note', (req, res) => {
    try {
      const parentRel = String(req.body?.relativePath || '');
      let name = String(req.body?.name || 'note.txt').trim().replace(/[^\w.\- ]/g, '_');
      if (!name.includes('.')) name += '.txt';
      const content = String(req.body?.content || '');
      const target = resolveSafeSharedPath(parentRel ? `${parentRel}/${name}` : name);
      fs.writeFileSync(target, content, 'utf8');
      res.json({ entries: listSharedDirectory(parentRel) });
    } catch (err) {
      res.status(400).json({ error: String(err) });
    }
  });

  app.post('/api/files/rename', (req, res) => {
    try {
      const rel = String(req.body?.relativePath || '');
      const rawNewName = String(req.body?.newName || '').trim();
      const newName = path.basename(rawNewName).replace(/[^\w.\- ()]/g, '_');
      if (!rel || !newName || newName === '.' || newName === '..') {
        res.status(400).json({ error: 'Valid item path and new name required.' });
        return;
      }
      const source = resolveSafeSharedPath(rel);
      const base = path.resolve(SHARED_ROOT);
      if (source === base || !fs.existsSync(source)) {
        res.status(404).json({ error: 'Source file or folder not found.' });
        return;
      }
      const target = path.join(path.dirname(source), newName);
      if (!target.startsWith(base + path.sep)) {
        res.status(400).json({ error: 'Invalid target filename.' });
        return;
      }
      if (fs.existsSync(target)) {
        res.status(409).json({ error: `An item named "${newName}" already exists.` });
        return;
      }
      fs.renameSync(source, target);
      const parent = rel.includes('/') ? rel.slice(0, rel.lastIndexOf('/')) : '';
      res.json({ entries: listSharedDirectory(parent), parentPath: parent });
    } catch (err) {
      res.status(400).json({ error: String(err) });
    }
  });

  app.post('/api/files/batch-delete', (req, res) => {
    try {
      const paths = Array.isArray(req.body?.relativePaths)
        ? (req.body.relativePaths as unknown[]).map((p) => String(p || ''))
        : [];
      const currentDir = String(req.body?.currentDir || '');
      const base = path.resolve(SHARED_ROOT);
      let deletedCount = 0;
      for (const rel of paths) {
        if (!rel) continue;
        const target = resolveSafeSharedPath(rel);
        if (target !== base && fs.existsSync(target)) {
          fs.rmSync(target, { recursive: true, force: true });
          deletedCount += 1;
        }
      }
      res.json({ deletedCount, entries: listSharedDirectory(currentDir) });
    } catch (err) {
      res.status(400).json({ error: String(err) });
    }
  });

  app.post('/api/files/upload', (req, res) => {
    upload.single('file')(req, res, (err) => {
      if (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Upload failed' });
        return;
      }
      const rel = typeof req.query.dir === 'string' ? req.query.dir : '';
      try {
        res.status(201).json({ entries: listSharedDirectory(rel) });
      } catch (listErr) {
        res.status(400).json({ error: String(listErr) });
      }
    });
  });

  app.get('/api/files/download', (req, res) => {
    try {
      const rel = String(req.query.path || '');
      const target = resolveSafeSharedPath(rel);
      if (!fs.existsSync(target) || fs.statSync(target).isDirectory()) {
        res.status(404).json({ error: 'File not found' });
        return;
      }
      res.download(target, path.basename(target));
    } catch (err) {
      res.status(400).json({ error: String(err) });
    }
  });

  app.get('/api/files/preview', (req, res) => {
    try {
      const rel = String(req.query.path || '');
      const target = resolveSafeSharedPath(rel);
      if (!fs.existsSync(target) || fs.statSync(target).isDirectory()) {
        res.status(404).json({ error: 'File not found' });
        return;
      }
      const stat = fs.statSync(target);
      const mime = guessMimeType(target);
      const fileName = path.basename(target);
      if (mime.startsWith('image/') && stat.size <= 4 * 1024 * 1024) {
        const b64 = fs.readFileSync(target).toString('base64');
        res.json({
          relativePath: rel,
          fileName,
          textPreview: null,
          imageDataUrl: `data:${mime};base64,${b64}`,
          mimeType: mime,
          sizeBytes: stat.size,
          error: null,
        });
        return;
      }
      if ((mime.startsWith('text/') || mime === 'application/json') && stat.size <= 512 * 1024) {
        res.json({
          relativePath: rel,
          fileName,
          textPreview: fs.readFileSync(target, 'utf8'),
          imageDataUrl: null,
          mimeType: mime,
          sizeBytes: stat.size,
          error: null,
        });
        return;
      }
      res.json({
        relativePath: rel,
        fileName,
        textPreview: null,
        imageDataUrl: null,
        mimeType: mime,
        sizeBytes: stat.size,
        error: 'Binary file preview not available; download to open.',
      });
    } catch (err) {
      res.status(400).json({ error: String(err) });
    }
  });

  app.delete('/api/files', (req, res) => {
    try {
      const rel = String(req.query.path || '');
      const target = resolveSafeSharedPath(rel);
      if (target === path.resolve(SHARED_ROOT)) {
        res.status(400).json({ error: 'Cannot delete root shared folder' });
        return;
      }
      if (fs.existsSync(target)) {
        fs.rmSync(target, { recursive: true, force: true });
      }
      const parent = rel.includes('/') ? rel.slice(0, rel.lastIndexOf('/')) : '';
      res.json({ entries: listSharedDirectory(parent) });
    } catch (err) {
      res.status(400).json({ error: String(err) });
    }
  });

  // --- Host Mode Control ---
  app.post('/api/host/toggle', async (req, res) => {
    const enable = Boolean(req.body?.discoverable);
    if (enable) {
      try {
        await startHostTlsServer();
        res.json(getHostStateSnapshot());
      } catch (err) {
        res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to start host' });
      }
    } else {
      stopHostTlsServer('Host turned off');
      res.json(getHostStateSnapshot());
    }
  });

  app.post('/api/host/rotate-pin', (_req, res) => {
    hostPin = generateSixDigitPin();
    broadcastWs('host:state', getHostStateSnapshot());
    res.json(getHostStateSnapshot());
  });

  app.post('/api/host/approve', (req, res) => {
    const duration = (req.body?.durationKey as TrustDurationKey) || store.state.preferences.defaultTrustDuration;
    if (pendingApprovalResolver) {
      pendingApprovalResolver(duration);
    }
    res.json(getHostStateSnapshot());
  });

  app.post('/api/host/deny', (_req, res) => {
    if (pendingApprovalResolver) {
      pendingApprovalResolver(null);
    }
    res.json(getHostStateSnapshot());
  });

  app.post('/api/host/share-screen', (req, res) => {
    hostSharingScreen = Boolean(req.body?.sharing);
    if (hostActiveSocket) {
      hostActiveSocket.write(
        encodeControlPacket({
          type: 'stream_status',
          active: hostSharingScreen,
          width: hostSharingScreen ? 1280 : 0,
          height: hostSharingScreen ? 720 : 0,
          bitrateBps: hostSharingScreen ? 4_000_000 : 0,
        })
      );
    }
    broadcastWs('host:state', getHostStateSnapshot());
    res.json(getHostStateSnapshot());
  });

  app.post('/api/host/emergency-stop', (_req, res) => {
    stopHostTlsServer('Emergency Stop triggered');
    res.json(getHostStateSnapshot());
  });

  // --- Remote Controller Mode Control ---
  app.post('/api/remote/connect', (req, res) => {
    const qrUri = typeof req.body?.qrUri === 'string' ? req.body.qrUri : null;
    const durationKey =
      (req.body?.durationKey as TrustDurationKey) || store.state.preferences.defaultTrustDuration;

    if (qrUri) {
      const parsed = parsePairingQrUri(qrUri);
      if (!parsed) {
        res.status(400).json({ error: 'Unrecognized wifilink://pair?... QR URI.' });
        return;
      }
      connectToRemotePeer({ ...parsed, durationKey });
      res.json(controllerState);
      return;
    }

    const host = String(req.body?.host || '').trim();
    const port = Number(req.body?.port || 49152);
    const peerId = String(req.body?.peerId || `${host}:${port}`);
    const deviceName = String(req.body?.deviceName || `${host}:${port}`);
    const platform = (String(req.body?.platform || 'ANDROID_PHONE') as DevicePlatform);
    const fingerprint = typeof req.body?.fingerprint === 'string' ? req.body.fingerprint : undefined;
    const pin = typeof req.body?.pin === 'string' && req.body.pin.trim() ? req.body.pin.trim() : undefined;

    if (!host || !Number.isInteger(port) || port < 1 || port > 65535) {
      res.status(400).json({ error: 'Valid IP/host and port required.' });
      return;
    }

    connectToRemotePeer({ peerId, deviceName, platform, host, port, fingerprint, pin, durationKey });
    res.json(controllerState);
  });

  app.post('/api/remote/submit-pin', (req, res) => {
    const pin = String(req.body?.pin || '').trim();
    const duration =
      (req.body?.durationKey as TrustDurationKey) || store.state.preferences.defaultTrustDuration;
    if (!/^\d{6}$/.test(pin)) {
      res.status(400).json({ error: '6-digit numeric PIN required.' });
      return;
    }
    if (pendingPinResolver) {
      pendingPinResolver({ pin, duration });
      pendingPinResolver = null;
      res.json({ ok: true });
      return;
    }
    if (lastPairingTarget) {
      connectToRemotePeer({
        ...lastPairingTarget,
        pin,
        durationKey: duration,
      });
      res.json({ ok: true });
      return;
    }
    res.status(400).json({ error: 'No pending pairing target. Select a peer to connect first.' });
  });

  app.post('/api/remote/auto-connect', async (_req, res) => {
    lanDiscovery.broadcastProbeAndBeacon();
    await new Promise((r) => setTimeout(r, 420));
    let peers = getDiscoveredPeersList();
    if (peers.length === 0) {
      await lanDiscovery.sweepSubnetTlsPeers();
      peers = getDiscoveredPeersList();
    }
    if (controllerState.status === 'CONNECTED') {
      res.json({
        ok: true,
        alreadyConnected: true,
        controllerState,
        peers,
      });
      return;
    }
    let candidate =
      peers.find(
        (p) =>
          p.peerId !== identity.peerId &&
          p.trustStatus === 'TRUSTED_ACTIVE'
      ) ||
      peers.find(
        (p) =>
          p.peerId !== identity.peerId &&
          p.trustStatus !== 'REVOKED' &&
          (isSameSubnetIpv4(p.host) || p.discoverySource === 'WS_BRIDGE')
      ) ||
      peers.find((p) => p.peerId !== identity.peerId && p.trustStatus !== 'REVOKED');

    if (!candidate) {
      candidate = (await probeSavedTrustedPeersForAutoConnect()) ?? undefined;
      if (candidate) {
        peers = [...peers, candidate];
      }
    }

    if (!candidate) {
      res.json({
        ok: false,
        matchedPeer: null,
        controllerState,
        peers,
        message: 'No active Wi-Fi, Hotspot, mDNS, or TLS 49152 peers responded on the network yet.',
      });
      return;
    }

    autoConnectAttemptTimestamps.set(candidate.peerId, Date.now());
    connectToRemotePeer({
      peerId: candidate.peerId,
      deviceName: candidate.deviceName,
      platform: candidate.platform,
      host: candidate.host,
      port: candidate.port,
      fingerprint: candidate.fingerprint,
      durationKey: store.state.preferences.defaultTrustDuration,
    });
    res.json({
      ok: true,
      matchedPeer: candidate,
      controllerState,
      peers,
    });
  });

  app.post('/api/remote/disconnect', (_req, res) => {
    disconnectController('User disconnected');
    res.json(controllerState);
  });

  app.post('/api/remote/input', (req, res) => {
    const msg = req.body as Record<string, unknown>;
    if (!msg || typeof msg.type !== 'string') {
      res.status(400).json({ error: 'Control message type required' });
      return;
    }
    if (controllerTlsSocket) {
      controllerTlsSocket.write(encodeControlPacket(msg));
      addProtocolLog('OUT', 'TLS_WIRE', msg.type, JSON.stringify(msg).slice(0, 140));
    } else if (controllerTargetPeer) {
      const mobile = wsMobilePeers.get(controllerTargetPeer.peerId);
      if (mobile && mobile.ws.readyState === WebSocket.OPEN) {
        mobile.ws.send(JSON.stringify({ type: 'remote:control', payload: msg }));
        addProtocolLog('OUT', 'WS_RELAY', msg.type, JSON.stringify(msg).slice(0, 140));
      }
    }
    res.json({ ok: true });
  });

  app.post('/api/remote/system-action', (req, res) => {
    const action = req.body?.action as SystemActionType;
    const msg = { type: 'input_system', action };
    if (controllerTlsSocket) {
      controllerTlsSocket.write(encodeControlPacket(msg));
    } else if (controllerTargetPeer) {
      const mobile = wsMobilePeers.get(controllerTargetPeer.peerId);
      if (mobile && mobile.ws.readyState === WebSocket.OPEN) {
        mobile.ws.send(JSON.stringify({ type: 'remote:control', payload: msg }));
      }
    }
    addProtocolLog('OUT', controllerTlsSocket ? 'TLS_WIRE' : 'WS_RELAY', 'input_system', action);
    res.json({ ok: true });
  });

  // --- Remote Peer File Relay & Audio Controls ---
  app.get('/api/remote/files/list', (req, res) => {
    const rel = String(req.query.path || '');
    if (controllerTlsSocket) {
      controllerTlsSocket.write(encodeControlPacket({ type: 'file_list_request', relativePath: rel }));
      addProtocolLog('OUT', 'TLS_WIRE', 'file_list_request', rel || '/');
      res.json({ ok: true });
      return;
    }
    if (controllerTargetPeer) {
      const mobile = wsMobilePeers.get(controllerTargetPeer.peerId);
      if (mobile && mobile.ws.readyState === WebSocket.OPEN) {
        mobile.ws.send(JSON.stringify({ type: 'remote:control', payload: { type: 'file_list_request', relativePath: rel } }));
        addProtocolLog('OUT', 'WS_RELAY', 'file_list_request', rel || '/');
        res.json({ ok: true });
        return;
      }
    }
    res.status(400).json({ error: 'No active remote device connected.' });
  });

  app.post('/api/remote/files/action', (req, res) => {
    const action = String(req.body?.action || 'PREVIEW_TEXT');
    const relativePath = String(req.body?.relativePath || '');
    const argument = typeof req.body?.argument === 'string' ? req.body.argument : null;
    if (controllerTlsSocket) {
      controllerTlsSocket.write(
        encodeControlPacket({ type: 'file_action_request', action, relativePath, argument })
      );
      addProtocolLog('OUT', 'TLS_WIRE', 'file_action_request', `${action} ${relativePath}`);
      res.json({ ok: true });
      return;
    }
    res.status(400).json({ error: 'Connect to a TLS remote peer to execute file actions.' });
  });

  app.post('/api/remote/files/folder', (req, res) => {
    const parentRel = String(req.body?.relativePath || '');
    const folderName = String(req.body?.name || '').trim();
    if (!folderName) {
      res.status(400).json({ error: 'Folder name required.' });
      return;
    }
    if (!controllerTlsSocket) {
      res.status(400).json({ error: 'Connect to a TLS remote peer first.' });
      return;
    }
    controllerTlsSocket.write(
      encodeControlPacket({
        type: 'file_action_request',
        action: 'CREATE_FOLDER',
        relativePath: parentRel,
        argument: folderName,
      })
    );
    addProtocolLog('OUT', 'TLS_WIRE', 'file_action_request', `CREATE_FOLDER ${parentRel ? `${parentRel}/` : ''}${folderName}`);
    res.json({ ok: true });
  });

  app.post('/api/remote/files/rename', (req, res) => {
    const relativePath = String(req.body?.relativePath || '');
    const newName = String(req.body?.newName || '').trim();
    if (!relativePath || !newName) {
      res.status(400).json({ error: 'Target path and new name required.' });
      return;
    }
    if (!controllerTlsSocket) {
      res.status(400).json({ error: 'Connect to a TLS remote peer first.' });
      return;
    }
    controllerTlsSocket.write(
      encodeControlPacket({
        type: 'file_action_request',
        action: 'RENAME',
        relativePath,
        argument: newName,
      })
    );
    addProtocolLog('OUT', 'TLS_WIRE', 'file_action_request', `RENAME ${relativePath} -> ${newName}`);
    res.json({ ok: true });
  });

  app.post('/api/remote/files/download', (req, res) => {
    const relativePath = String(req.body?.relativePath || '');
    if (!relativePath) {
      res.status(400).json({ error: 'Remote relativePath required.' });
      return;
    }
    if (!controllerTlsSocket) {
      res.status(400).json({ error: 'Connect to a TLS remote peer first.' });
      return;
    }
    controllerTlsSocket.write(
      encodeControlPacket({ type: 'file_download_request', relativePath })
    );
    addProtocolLog('OUT', 'TLS_WIRE', 'file_download_request', relativePath);
    res.json({ ok: true });
  });

  app.post('/api/remote/files/push', (req, res) => {
    try {
      const relativePath = String(req.body?.relativePath || '');
      const destDir = String(req.body?.destinationDirPath || '');
      const fullPath = resolveSafeSharedPath(relativePath);
      if (!fs.existsSync(fullPath) || fs.statSync(fullPath).isDirectory()) {
        res.status(404).json({ error: 'Local file not found' });
        return;
      }
      if (!controllerTlsSocket) {
        res.status(400).json({ error: 'Connect to a remote TLS peer first.' });
        return;
      }
      const transferId = crypto.randomUUID();
      const fileName = path.basename(fullPath);
      const bytes = fs.readFileSync(fullPath);
      controllerTlsSocket.write(
        encodeControlPacket({
          type: 'file_transfer_start',
          transferId,
          fileName,
          destinationDirPath: destDir,
          totalBytes: bytes.length,
          mimeType: guessMimeType(fileName),
        })
      );
      const chunkSize = 48 * 1024;
      let chunkIndex = 0;
      for (let off = 0; off < bytes.length; off += chunkSize) {
        controllerTlsSocket.write(
          encodeControlPacket({
            type: 'file_transfer_chunk',
            transferId,
            chunkIndex,
            dataBase64: bytes.subarray(off, off + chunkSize).toString('base64'),
          })
        );
        chunkIndex += 1;
      }
      controllerTlsSocket.write(
        encodeControlPacket({
          type: 'file_transfer_complete',
          transferId,
          success: true,
        })
      );
      addProtocolLog('OUT', 'TLS_WIRE', 'file_transfer', `Sent ${fileName} (${bytes.length} B)`);
      res.json({ ok: true, fileName, bytes: bytes.length });
    } catch (err) {
      res.status(400).json({ error: String(err) });
    }
  });

  app.post('/api/remote/audio-control', (req, res) => {
    const enabled = Boolean(req.body?.enabled);
    const source = (String(req.body?.source || 'DEVICE_PLAYBACK') as AudioSourceMode);
    if (!controllerTlsSocket) {
      res.status(400).json({ error: 'Connect to a remote TLS peer first.' });
      return;
    }
    controllerTlsSocket.write(encodeControlPacket({ type: 'audio_control', enabled, source }));
    addProtocolLog('OUT', 'TLS_WIRE', 'audio_control', `${enabled ? 'START' : 'STOP'} ${source}`);
    res.json({ ok: true });
  });

  // --- Audio & Recordings Studio ---
  app.get('/api/audio/recordings', (_req, res) => {
    res.json({ recordings: listRecordings() });
  });

  app.post('/api/audio/recordings', (req, res) => {
    recordingUpload.single('audio')(req, res, (err) => {
      if (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Recording upload failed' });
        return;
      }
      res.status(201).json({ recordings: listRecordings() });
    });
  });

  app.get('/api/audio/recordings/:name', (req, res) => {
    try {
      const full = resolveSafeRecordingPath(req.params.name);
      if (!fs.existsSync(full)) {
        res.status(404).json({ error: 'Recording not found' });
        return;
      }
      res.sendFile(full);
    } catch (err) {
      res.status(400).json({ error: String(err) });
    }
  });

  app.delete('/api/audio/recordings/:name', (req, res) => {
    try {
      const full = resolveSafeRecordingPath(req.params.name);
      if (fs.existsSync(full)) {
        fs.rmSync(full, { force: true });
      }
      res.json({ recordings: listRecordings() });
    } catch (err) {
      res.status(400).json({ error: String(err) });
    }
  });

  // --- Anytime Mobile Controller Bridge ---
  app.get('/api/mobile-bridge/status', (_req, res) => {
    res.json(getAnytimeMobileStateSnapshot());
  });

  app.post('/api/mobile-bridge/toggle', (req, res) => {
    if (typeof req.body?.enabled === 'boolean') {
      store.state.anytimeMobile.enabled = req.body.enabled;
    }
    if (typeof req.body?.autoApproveTrusted === 'boolean') {
      store.state.anytimeMobile.autoApproveTrusted = req.body.autoApproveTrusted;
    }
    if (typeof req.body?.autoApproveSameLan === 'boolean') {
      store.state.anytimeMobile.autoApproveSameLan = req.body.autoApproveSameLan;
      store.state.preferences.autoApproveSameLan = req.body.autoApproveSameLan;
    }
    store.save();
    if (!store.state.anytimeMobile.enabled) {
      for (const ctrl of connectedMobileControllers.values()) {
        ctrl.ws.send(JSON.stringify({ type: 'mobile:revoked', payload: { reason: 'Mobile control paused by desktop' } }));
        ctrl.ws.close();
      }
      connectedMobileControllers.clear();
    }
    const snapshot = getAnytimeMobileStateSnapshot();
    broadcastWs('anytime:state', snapshot);
    res.json(snapshot);
  });

  app.post('/api/mobile-bridge/rotate-pin', (_req, res) => {
    store.state.anytimeMobile.accessPin = generateSixDigitPin();
    store.save();
    const snapshot = getAnytimeMobileStateSnapshot();
    broadcastWs('anytime:state', snapshot);
    res.json(snapshot);
  });

  app.post('/api/mobile-bridge/pair', (req, res) => {
    if (!store.state.anytimeMobile.enabled) {
      res.status(403).json({ error: 'Anytime Mobile Control is currently paused on the desktop.' });
      return;
    }
    const existingToken = typeof req.body?.mobileToken === 'string' ? req.body.mobileToken.trim() : '';
    const pin = typeof req.body?.pin === 'string' ? req.body.pin.trim() : '';
    const autoSameLanRequest = Boolean(req.body?.sameLanAuto);
    const deviceName = String(req.body?.deviceName || 'Mobile Controller').trim().slice(0, 48);
    const platform = String(req.body?.platform || 'MOBILE_BROWSER').slice(0, 32);
    const clientIp =
      (req.headers['x-forwarded-for'] as string | undefined)?.split(',')[0]?.trim() ||
      req.socket.remoteAddress?.replace('::ffff:', '') ||
      '127.0.0.1';

    const now = Date.now();
    if (existingToken && store.state.anytimeMobile.autoApproveTrusted) {
      const saved = store.state.anytimeMobile.trustedDevices.find(
        (d) => d.token === existingToken && !d.revoked
      );
      if (saved) {
        saved.lastActiveMs = now;
        saved.deviceName = deviceName || saved.deviceName;
        store.save();
        broadcastWs('anytime:state', getAnytimeMobileStateSnapshot());
        res.json({ ok: true, mobileToken: saved.token, deviceName: saved.deviceName });
        return;
      }
    }

    const sameLanAllowed =
      autoSameLanRequest &&
      store.state.anytimeMobile.autoApproveSameLan &&
      isSameSubnetIpv4(clientIp);

    if (!sameLanAllowed && !constantTimePinEquals(store.state.anytimeMobile.accessPin, pin)) {
      res.status(401).json({ error: 'Invalid 6-digit mobile access PIN.' });
      return;
    }

    const newToken = crypto.randomBytes(24).toString('hex');
    store.state.anytimeMobile.trustedDevices.unshift({
      token: newToken,
      deviceName,
      platform,
      pairedAtMs: now,
      lastActiveMs: now,
      revoked: false,
    });
    if (store.state.anytimeMobile.trustedDevices.length > 25) {
      store.state.anytimeMobile.trustedDevices.pop();
    }
    store.save();
    broadcastWs('anytime:state', getAnytimeMobileStateSnapshot());
    res.status(201).json({ ok: true, mobileToken: newToken, deviceName });
  });

  app.post('/api/mobile-bridge/revoke', (req, res) => {
    const token = String(req.body?.token || '');
    const device = store.state.anytimeMobile.trustedDevices.find((d) => d.token === token);
    if (device) {
      device.revoked = true;
      store.save();
    }
    for (const [sid, ctrl] of connectedMobileControllers.entries()) {
      if (ctrl.token === token) {
        ctrl.ws.send(JSON.stringify({ type: 'mobile:revoked', payload: { reason: 'Access revoked by desktop' } }));
        ctrl.ws.close();
        connectedMobileControllers.delete(sid);
      }
    }
    const snapshot = getAnytimeMobileStateSnapshot();
    broadcastWs('anytime:state', snapshot);
    res.json(snapshot);
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws, req) => {
    wsClients.add(ws);
    let registeredMobilePeerId: string | null = null;
    let mobileControllerSessionId: string | null = null;
    const remoteIp =
      (req.headers['x-forwarded-for'] as string | undefined)?.split(',')[0]?.trim() ||
      req.socket.remoteAddress?.replace('::ffff:', '') ||
      '127.0.0.1';

    ws.on('message', (raw) => {
      let msg: { type?: string; payload?: Record<string, unknown> };
      try {
        msg = JSON.parse(raw.toString());
      } catch {
        return;
      }
      if (!msg?.type) return;
      const payload = msg.payload || {};

      if (msg.type === 'mobile:announce') {
        const peerId = String(payload.peerId || crypto.randomUUID());
        registeredMobilePeerId = peerId;
        const peer: DiscoveredPeer = {
          peerId,
          deviceName: String(payload.deviceName || 'Mobile Companion'),
          platform: (String(payload.platform || 'ANDROID_PHONE') as DevicePlatform),
          host: remoteIp,
          port: PORT,
          fingerprint: String(payload.fingerprint || identity.fingerprint),
          trustStatus: 'UNTRUSTED',
          trustExpiresAtMs: null,
          lastSeenMs: Date.now(),
          discoverySource: 'WS_BRIDGE',
        };
        wsMobilePeers.set(peerId, { ws, peer });
        const peers = getDiscoveredPeersList();
        broadcastWs('peers:updated', peers);
        maybeAutoConnectTrustedLanPeer(peers);
      } else if (msg.type === 'mobile:controller_auth') {
        if (!store.state.anytimeMobile.enabled) {
          ws.send(JSON.stringify({ type: 'mobile:auth_error', payload: { error: 'Mobile control is paused on desktop.' } }));
          return;
        }
        const token = String(payload.mobileToken || '').trim();
        const saved = store.state.anytimeMobile.trustedDevices.find(
          (d) => d.token === token && !d.revoked
        );
        if (!saved) {
          ws.send(JSON.stringify({ type: 'mobile:auth_error', payload: { error: 'Session expired or revoked. Re-pair with PIN.' } }));
          return;
        }
        saved.lastActiveMs = Date.now();
        store.save();

        mobileControllerSessionId = crypto.randomUUID();
        connectedMobileControllers.set(mobileControllerSessionId, {
          ws,
          sessionId: mobileControllerSessionId,
          token: saved.token,
          deviceName: saved.deviceName,
          platform: saved.platform,
          ip: remoteIp,
          connectedAtMs: Date.now(),
        });
        ws.send(
          JSON.stringify({
            type: 'mobile:auth_ok',
            payload: {
              sessionId: mobileControllerSessionId,
              desktopName: store.state.preferences.deviceName,
              localIpv4: getLocalLanIp().ip || '127.0.0.1',
            },
          })
        );
        broadcastWs('anytime:state', getAnytimeMobileStateSnapshot());
        addProtocolLog('IN', 'WS_RELAY', 'mobile_paired', `${saved.deviceName} (${remoteIp}) attached`);
      } else if (msg.type === 'mobile:command') {
        if (!mobileControllerSessionId || !connectedMobileControllers.has(mobileControllerSessionId)) {
          return;
        }
        const ctrl = connectedMobileControllers.get(mobileControllerSessionId)!;
        const cmdPayload = {
          ...payload,
          fromDevice: ctrl.deviceName,
          timestampMs: Date.now(),
        };
        broadcastWs('desktop:command', cmdPayload);
        if (payload.kind !== 'cursor_move') {
          addProtocolLog('IN', 'WS_RELAY', `mobile:${String(payload.kind || 'cmd')}`, `${ctrl.deviceName}: ${JSON.stringify(payload).slice(0, 100)}`);
        }
      } else if (msg.type === 'desktop:state_sync') {
        // Relay desktop live speed/tab/clipboard status to connected mobile controllers
        const frame = JSON.stringify({ type: 'desktop:state_sync', payload });
        for (const ctrl of connectedMobileControllers.values()) {
          if (ctrl.ws.readyState === WebSocket.OPEN) {
            ctrl.ws.send(frame);
          }
        }
      } else if (msg.type === 'host:screen_frame') {
        // Relay captured screen frame from desktop host to connected viewers & mobile controllers
        broadcastWs('remote:screen_frame', payload);
      } else if (msg.type === 'remote:control_ack') {
        addProtocolLog('IN', 'WS_RELAY', 'control_ack', JSON.stringify(payload).slice(0, 120));
      }
    });

    ws.on('close', () => {
      wsClients.delete(ws);
      if (registeredMobilePeerId) {
        wsMobilePeers.delete(registeredMobilePeerId);
        broadcastWs('peers:updated', getDiscoveredPeersList());
      }
      if (mobileControllerSessionId) {
        connectedMobileControllers.delete(mobileControllerSessionId);
        broadcastWs('anytime:state', getAnytimeMobileStateSnapshot());
      }
    });
  });

  // --- Cross-Platform Desktop Installer & Portable Package Downloads ---
  app.get('/api/downloads/info', (_req, res) => {
    const lan = getLocalLanIp();
    res.json({
      localIpv4: lan.ip || '127.0.0.1',
      port: PORT,
      hostPort: hostPort || 49152,
      serverPlatform: os.platform(),
      serverArch: os.arch(),
      nodeVersion: process.version,
    });
  });

  app.get('/api/downloads/:artifact', async (req, res) => {
    const artifact = req.params.artifact as DesktopArtifactId;
    const allowed: DesktopArtifactId[] = [
      'linux-installer',
      'portable-tar-gz',
      'windows-zip',
      'linux-launcher',
      'windows-launcher',
      'macos-launcher',
    ];
    if (!allowed.includes(artifact)) {
      res.status(404).json({ error: 'Unknown desktop package target.' });
      return;
    }
    try {
      const lan = getLocalLanIp();
      const targetUrl =
        lan.ip && lan.ip !== '127.0.0.1'
          ? `http://${lan.ip}:${PORT}`
          : `${req.protocol}://${req.get('host')}`;
      const pkg = await generateDesktopArtifact(artifact, currentDir, targetUrl);
      res.setHeader('Content-Type', pkg.mimeType);
      res.setHeader('Content-Disposition', `attachment; filename="${pkg.filename}"`);
      res.setHeader('Cache-Control', 'no-store');
      res.send(pkg.content);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to build desktop package.',
      });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(currentDir, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', async () => {
    console.log(`WiFiLink Desktop server listening on http://0.0.0.0:${PORT}`);
    lanDiscovery.start();
    if (store.state.preferences.autoHostOnLan) {
      try {
        await startHostTlsServer();
        lanDiscovery.broadcastProbeAndBeacon();
      } catch (err) {
        console.warn('Auto-start LAN host skipped:', err);
      }
    }

    // Initial background subnet sweep + periodic auto-connect loop
    setTimeout(async () => {
      if (getDiscoveredPeersList().length === 0) {
        await lanDiscovery.sweepSubnetTlsPeers();
      }
      const peers = getDiscoveredPeersList();
      if (peers.length > 0) {
        broadcastWs('peers:updated', peers);
        maybeAutoConnectTrustedLanPeer(peers);
      } else if (controllerState.status === 'IDLE') {
        const savedPeer = await probeSavedTrustedPeersForAutoConnect();
        if (savedPeer) {
          maybeAutoConnectTrustedLanPeer([savedPeer]);
        }
      }
    }, 2000);

    setInterval(async () => {
      if (!store.state.preferences.autoReconnectTrusted) return;
      if (controllerState.status === 'CONNECTED' || controllerState.status === 'CONNECTING' || controllerState.status === 'PAIRING_REQUIRED' || controllerState.status === 'AWAITING_APPROVAL') {
        return;
      }
      const peers = getDiscoveredPeersList();
      if (peers.length > 0) {
        maybeAutoConnectTrustedLanPeer(peers);
      } else {
        const savedPeer = await probeSavedTrustedPeersForAutoConnect();
        if (savedPeer) {
          maybeAutoConnectTrustedLanPeer([savedPeer]);
        }
      }
    }, 5000);
  });
}

startServer().catch((err) => {
  console.error('Failed to start WiFiLink Desktop server:', err);
  process.exit(1);
});
