import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type {
  AccountRole,
  AuthenticatedUser,
  ConnectionHistoryRecord,
  DesktopPreferences,
  DevicePlatform,
  ScreenTimePolicy,
  SpeedTestRecord,
  TrustDurationKey,
  TrustedMobileToken,
  TrustedPeerRecord,
  TrustStatus,
} from '../src/types.ts';

export const WIRE_MAGIC = 0x574c; // "WL"
export const TYPE_CONTROL = 0x01;
export const TYPE_VIDEO = 0x02;
export const TYPE_AUDIO = 0x03;
export const FLAG_KEYFRAME = 1 << 0;
export const FLAG_JPEG_IMAGE = 1 << 16; // 0x10000 matching Android VideoFramePacket.FLAG_JPEG_IMAGE
export const MAX_PACKET_BYTES = 8 * 1024 * 1024;

export const TRUST_DURATIONS_MS: Record<TrustDurationKey, number | null> = {
  ONE_HOUR: 60 * 60 * 1000,
  TWENTY_FOUR_HOURS: 24 * 60 * 60 * 1000,
  SEVEN_DAYS: 7 * 24 * 60 * 60 * 1000,
  UNTIL_REVOKED: null,
};

// Matches AuthSecurityManager.kt PBKDF2-HMAC-SHA256 activation verification
const ACTIVATION_SALT = Buffer.from('V2lGaUxpbmtBZHYyMDI2IQ==', 'base64');
const ACTIVATION_DIGEST = Buffer.from(
  'T57UZLTa8r4XMTLjR15TCkKqq4e8Me0051ReAip1zcY=',
  'base64'
);
const PBKDF2_ITERATIONS = 65_536;
const PBKDF2_KEYLEN = 32;

export function verifyActivationCode(code: string): boolean {
  const normalized = code.trim();
  if (!normalized) return false;
  const derived = crypto.pbkdf2Sync(
    normalized,
    ACTIVATION_SALT,
    PBKDF2_ITERATIONS,
    PBKDF2_KEYLEN,
    'sha256'
  );
  return crypto.timingSafeEqual(derived, ACTIVATION_DIGEST);
}

export function hashPassword(password: string): { saltB64: string; hashB64: string } {
  const salt = crypto.randomBytes(16);
  const hash = crypto.pbkdf2Sync(password, salt, PBKDF2_ITERATIONS, PBKDF2_KEYLEN, 'sha256');
  return {
    saltB64: salt.toString('base64'),
    hashB64: hash.toString('base64'),
  };
}

export function verifyPassword(password: string, saltB64: string, hashB64: string): boolean {
  const salt = Buffer.from(saltB64, 'base64');
  const expected = Buffer.from(hashB64, 'base64');
  const actual = crypto.pbkdf2Sync(password, salt, PBKDF2_ITERATIONS, PBKDF2_KEYLEN, 'sha256');
  if (actual.length !== expected.length) return false;
  return crypto.timingSafeEqual(actual, expected);
}

export function generateSixDigitPin(): string {
  return String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');
}

export function constantTimePinEquals(expected: string, candidate?: string | null): boolean {
  if (!candidate || expected.length !== candidate.length) return false;
  return crypto.timingSafeEqual(Buffer.from(expected, 'utf8'), Buffer.from(candidate, 'utf8'));
}

export function computeCertFingerprintFromPem(certPem: string): string {
  const x509 = new crypto.X509Certificate(certPem);
  const sha256Hex = crypto.createHash('sha256').update(x509.raw).digest('hex').toUpperCase();
  return sha256Hex.match(/.{1,2}/g)?.join(':') || sha256Hex;
}

export function buildPairingQrUri(params: {
  peerId: string;
  deviceName: string;
  host: string;
  port: number;
  fingerprint: string;
  pin: string;
}): string {
  const encodedName = encodeURIComponent(params.deviceName);
  return (
    `wifilink://pair?id=${params.peerId}&name=${encodedName}&plat=DESKTOP` +
    `&host=${params.host}&port=${params.port}&fp=${params.fingerprint}&pin=${params.pin}`
  );
}

export function parsePairingQrUri(raw: string): {
  peerId: string;
  deviceName: string;
  platform: DevicePlatform;
  host: string;
  port: number;
  fingerprint: string;
  pin: string;
} | null {
  const trimmed = raw.trim();
  if (!trimmed.startsWith('wifilink://pair?')) return null;
  try {
    const url = new URL(trimmed.replace('wifilink://pair?', 'https://wifilink.local/pair?'));
    const peerId = url.searchParams.get('id')?.trim();
    const host = url.searchParams.get('host')?.trim();
    const fp = url.searchParams.get('fp')?.trim();
    const pin = url.searchParams.get('pin')?.trim();
    const port = Number(url.searchParams.get('port'));
    const name = url.searchParams.get('name')?.trim() || 'WiFiLink Device';
    const platRaw = url.searchParams.get('plat')?.trim() || 'ANDROID_PHONE';
    if (!peerId || !host || !fp || !pin || !/^\d{6}$/.test(pin)) return null;
    if (!Number.isInteger(port) || port < 1 || port > 65535) return null;
    const platform: DevicePlatform =
      platRaw === 'ANDROID_PHONE' ||
      platRaw === 'ANDROID_TABLET' ||
      platRaw === 'ANDROID_DEX' ||
      platRaw === 'DESKTOP'
        ? platRaw
        : 'ANDROID_PHONE';
    return { peerId, deviceName: name, platform, host, port, fingerprint: fp, pin };
  } catch {
    return null;
  }
}

export interface DesktopIdentity {
  peerId: string;
  certPem: string;
  keyPem: string;
  fingerprint: string;
}

function createSelfSignedEcCert(commonName: string): { certPem: string; keyPem: string } {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ec', {
    namedCurve: 'prime256v1',
  });
  const keyPem = privateKey.export({ type: 'pkcs8', format: 'pem' }) as string;

  // Build minimal X.509 v3 self-signed cert in DER using ASN.1 helper so OpenSSL isn't required at runtime
  const certPem = buildMinimalSelfSignedX509(commonName, publicKey, privateKey);
  return { certPem, keyPem };
}

// Minimal DER ASN.1 X.509 v3 ECDSA-SHA256 certificate generator (zero external binaries)
function derLen(len: number): Buffer {
  if (len < 128) return Buffer.from([len]);
  const bytes: number[] = [];
  let n = len;
  while (n > 0) {
    bytes.unshift(n & 0xff);
    n >>= 8;
  }
  return Buffer.from([0x80 | bytes.length, ...bytes]);
}

function derTag(tag: number, content: Buffer): Buffer {
  return Buffer.concat([Buffer.from([tag]), derLen(content.length), content]);
}

function derSeq(...items: Buffer[]): Buffer {
  return derTag(0x30, Buffer.concat(items));
}

function derSet(...items: Buffer[]): Buffer {
  return derTag(0x31, Buffer.concat(items));
}

function derOid(oidStr: string): Buffer {
  const parts = oidStr.split('.').map(Number);
  const out: number[] = [parts[0] * 40 + parts[1]];
  for (let i = 2; i < parts.length; i++) {
    let v = parts[i];
    if (v === 0) {
      out.push(0);
      continue;
    }
    const stack: number[] = [];
    while (v > 0) {
      stack.unshift((v & 0x7f) | (stack.length > 0 ? 0x80 : 0));
      v >>= 7;
    }
    out.push(...stack);
  }
  return derTag(0x06, Buffer.from(out));
}

function derInt(bufOrNum: Buffer | number): Buffer {
  let b = typeof bufOrNum === 'number' ? Buffer.from([bufOrNum]) : bufOrNum;
  if (b[0] & 0x80) b = Buffer.concat([Buffer.from([0x00]), b]);
  return derTag(0x02, b);
}

function derUtcTime(date: Date): Buffer {
  const pad = (n: number) => String(n).padStart(2, '0');
  const s =
    pad(date.getUTCFullYear() % 100) +
    pad(date.getUTCMonth() + 1) +
    pad(date.getUTCDate()) +
    pad(date.getUTCHours()) +
    pad(date.getUTCMinutes()) +
    pad(date.getUTCSeconds()) +
    'Z';
  return derTag(0x17, Buffer.from(s, 'ascii'));
}

function buildMinimalSelfSignedX509(
  commonName: string,
  publicKey: crypto.KeyObject,
  privateKey: crypto.KeyObject
): string {
  const serial = crypto.randomBytes(16);
  serial[0] &= 0x7f;

  // ecdsa-with-SHA256: 1.2.840.10045.4.3.2
  const sigAlg = derSeq(derOid('1.2.840.10045.4.3.2'));
  const name = derSeq(
    derSet(derSeq(derOid('2.5.4.3'), derTag(0x0c, Buffer.from(commonName, 'utf8'))))
  );
  const notBefore = new Date(Date.UTC(2020, 0, 1, 0, 0, 0));
  const notAfter = new Date(Date.UTC(2049, 11, 31, 23, 59, 59));
  const validity = derSeq(derUtcTime(notBefore), derUtcTime(notAfter));
  const spkiDer = publicKey.export({ type: 'spki', format: 'der' }) as Buffer;

  const tbs = derSeq(
    derTag(0xa0, derInt(2)), // v3
    derInt(serial),
    sigAlg,
    name,
    validity,
    name,
    spkiDer
  );

  const signer = crypto.createSign('SHA256');
  signer.update(tbs);
  const signature = signer.sign(privateKey);
  const sigBitString = derTag(0x03, Buffer.concat([Buffer.from([0x00]), signature]));
  const certDer = derSeq(tbs, sigAlg, sigBitString);

  const b64 = certDer.toString('base64').match(/.{1,64}/g)?.join('\n') || '';
  return `-----BEGIN CERTIFICATE-----\n${b64}\n-----END CERTIFICATE-----\n`;
}

export function loadOrCreateDesktopIdentity(configDir: string): DesktopIdentity {
  fs.mkdirSync(configDir, { recursive: true });
  const idPath = path.join(configDir, 'identity.json');
  const certPath = path.join(configDir, 'device_cert.pem');
  const keyPath = path.join(configDir, 'device_key.pem');

  if (fs.existsSync(idPath) && fs.existsSync(certPath) && fs.existsSync(keyPath)) {
    try {
      const meta = JSON.parse(fs.readFileSync(idPath, 'utf8')) as { peerId: string };
      let certPem = fs.readFileSync(certPath, 'utf8');
      const keyPem = fs.readFileSync(keyPath, 'utf8');
      const parsedCert = new crypto.X509Certificate(certPem);
      // Re-sign using existing keypair if old cert has NotBefore after 2024 (clock skew fix for real Android phones)
      if (parsedCert.validFromDate.getTime() > Date.UTC(2024, 0, 1)) {
        const privateKey = crypto.createPrivateKey(keyPem);
        const publicKey = crypto.createPublicKey(privateKey);
        certPem = buildMinimalSelfSignedX509(
          `WiFiLink-${meta.peerId.slice(0, 12)}`,
          publicKey,
          privateKey
        );
        const updatedFp = computeCertFingerprintFromPem(certPem);
        fs.writeFileSync(certPath, certPem, 'utf8');
        fs.writeFileSync(
          idPath,
          JSON.stringify({ peerId: meta.peerId, fingerprint: updatedFp }, null, 2),
          'utf8'
        );
        return { peerId: meta.peerId, certPem, keyPem, fingerprint: updatedFp };
      }
      const fingerprint = computeCertFingerprintFromPem(certPem);
      return { peerId: meta.peerId, certPem, keyPem, fingerprint };
    } catch {
      // Regenerate if corrupt
    }
  }

  const peerId = crypto.randomUUID();
  const { certPem, keyPem } = createSelfSignedEcCert(`WiFiLink-${peerId.slice(0, 12)}`);
  const fingerprint = computeCertFingerprintFromPem(certPem);
  fs.writeFileSync(certPath, certPem, 'utf8');
  fs.writeFileSync(keyPath, keyPem, 'utf8');
  fs.writeFileSync(idPath, JSON.stringify({ peerId, fingerprint }, null, 2), 'utf8');
  return { peerId, certPem, keyPem, fingerprint };
}

export function signNonceWithIdentity(keyPem: string, nonce: string): string {
  const signer = crypto.createSign('SHA256');
  signer.update(Buffer.from(nonce, 'utf8'));
  return signer.sign(keyPem).toString('base64');
}

export function verifyPeerSignature(certDer: Buffer, nonce: string, signatureB64: string): boolean {
  try {
    const x509 = new crypto.X509Certificate(certDer);
    const verifier = crypto.createVerify('SHA256');
    verifier.update(Buffer.from(nonce, 'utf8'));
    return verifier.verify(x509.publicKey, Buffer.from(signatureB64, 'base64'));
  } catch {
    return false;
  }
}

export function encodeControlPacket(payload: Record<string, unknown>): Buffer {
  const jsonBuf = Buffer.from(JSON.stringify(payload), 'utf8');
  const header = Buffer.alloc(7);
  header.writeUInt16BE(WIRE_MAGIC, 0);
  header.writeUInt8(TYPE_CONTROL, 2);
  header.writeUInt32BE(jsonBuf.length, 3);
  return Buffer.concat([header, jsonBuf]);
}

export function encodeVideoPacket(
  flags: number,
  ptsUs: bigint,
  width: number,
  height: number,
  rotation: number,
  nalBytes: Buffer
): Buffer {
  const header = Buffer.alloc(24);
  header.writeUInt16BE(WIRE_MAGIC, 0);
  header.writeUInt8(TYPE_VIDEO, 2);
  header.writeUInt32BE(flags, 3);
  header.writeBigInt64BE(ptsUs, 7);
  header.writeUInt16BE(width, 15);
  header.writeUInt16BE(height, 17);
  header.writeUInt8(rotation, 19);
  header.writeUInt32BE(nalBytes.length, 20);
  return Buffer.concat([header, nalBytes]);
}

export function encodeAudioPacket(
  ptsUs: bigint,
  sampleRateHz: number,
  channels: number,
  pcmBytes: Buffer
): Buffer {
  const header = Buffer.alloc(20);
  header.writeUInt16BE(WIRE_MAGIC, 0);
  header.writeUInt8(TYPE_AUDIO, 2);
  header.writeBigInt64BE(ptsUs, 3);
  header.writeUInt32BE(Math.max(8000, Math.round(sampleRateHz)), 11);
  header.writeUInt8(Math.max(1, Math.min(2, channels)), 15);
  header.writeUInt32BE(pcmBytes.length, 16);
  return Buffer.concat([header, pcmBytes]);
}

export type ParsedWirePacket =
  | { kind: 'control'; message: Record<string, unknown> }
  | {
      kind: 'video';
      flags: number;
      ptsUs: number;
      width: number;
      height: number;
      rotation: number;
      data: Buffer;
    }
  | {
      kind: 'audio';
      ptsUs: number;
      sampleRateHz: number;
      channels: number;
      data: Buffer;
    };

export class WirePacketDecoder {
  private buffer = Buffer.alloc(0);

  push(chunk: Buffer): ParsedWirePacket[] {
    this.buffer = Buffer.concat([this.buffer, chunk]);
    const packets: ParsedWirePacket[] = [];

    while (this.buffer.length >= 3) {
      const magic = this.buffer.readUInt16BE(0);
      if (magic !== WIRE_MAGIC) {
        throw new Error(`Invalid wire magic: 0x${magic.toString(16)}`);
      }
      const pktType = this.buffer.readUInt8(2);

      if (pktType === TYPE_CONTROL) {
        if (this.buffer.length < 7) break;
        const len = this.buffer.readUInt32BE(3);
        if (len <= 0 || len > MAX_PACKET_BYTES) throw new Error(`Invalid control length: ${len}`);
        if (this.buffer.length < 7 + len) break;
        const jsonStr = this.buffer.subarray(7, 7 + len).toString('utf8');
        this.buffer = this.buffer.subarray(7 + len);
        packets.push({ kind: 'control', message: JSON.parse(jsonStr) as Record<string, unknown> });
      } else if (pktType === TYPE_VIDEO) {
        if (this.buffer.length < 24) break;
        const flags = this.buffer.readUInt32BE(3);
        const ptsUs = Number(this.buffer.readBigInt64BE(7));
        const width = this.buffer.readUInt16BE(15);
        const height = this.buffer.readUInt16BE(17);
        const rotation = this.buffer.readUInt8(19);
        const len = this.buffer.readUInt32BE(20);
        if (len < 0 || len > MAX_PACKET_BYTES) throw new Error(`Invalid video length: ${len}`);
        if (this.buffer.length < 24 + len) break;
        const data = Buffer.from(this.buffer.subarray(24, 24 + len));
        this.buffer = this.buffer.subarray(24 + len);
        packets.push({ kind: 'video', flags, ptsUs, width, height, rotation, data });
      } else if (pktType === TYPE_AUDIO) {
        if (this.buffer.length < 20) break;
        const ptsUs = Number(this.buffer.readBigInt64BE(3));
        const sampleRateHz = this.buffer.readUInt32BE(11);
        const channels = this.buffer.readUInt8(15);
        const len = this.buffer.readUInt32BE(16);
        if (len < 0 || len > MAX_PACKET_BYTES) throw new Error(`Invalid audio length: ${len}`);
        if (this.buffer.length < 20 + len) break;
        const data = Buffer.from(this.buffer.subarray(20, 20 + len));
        this.buffer = this.buffer.subarray(20 + len);
        packets.push({ kind: 'audio', ptsUs, sampleRateHz, channels, data });
      } else {
        throw new Error(`Unknown packet type: ${pktType}`);
      }
    }

    return packets;
  }
}

export interface StoredAccount {
  username: string;
  role: Exclude<AccountRole, 'LOGGED_OUT'>;
  saltB64: string;
  hashB64: string;
  createdAtMs: number;
}

export interface LocalDatabaseState {
  accounts: StoredAccount[];
  activeSession: AuthenticatedUser | null;
  speedHistory: SpeedTestRecord[];
  trustedPeers: TrustedPeerRecord[];
  connectionHistory: ConnectionHistoryRecord[];
  preferences: DesktopPreferences;
  screenTimePolicy: ScreenTimePolicy;
  anytimeMobile: {
    enabled: boolean;
    accessPin: string;
    autoApproveTrusted: boolean;
    autoApproveSameLan: boolean;
    trustedDevices: TrustedMobileToken[];
  };
}

export function evaluateTrustStatus(peer: TrustedPeerRecord, nowMs = Date.now()): TrustStatus {
  if (peer.isRevoked) return 'REVOKED';
  if (peer.expiresAtMs !== null && nowMs >= peer.expiresAtMs) return 'TRUST_EXPIRED';
  return 'TRUSTED_ACTIVE';
}

export class LocalDataStore {
  private dbPath: string;
  public state: LocalDatabaseState;

  constructor(configDir: string, defaultDeviceName: string) {
    fs.mkdirSync(configDir, { recursive: true });
    this.dbPath = path.join(configDir, 'wifilink_store.json');
    this.state = {
      accounts: [],
      activeSession: null,
      speedHistory: [],
      trustedPeers: [],
      connectionHistory: [],
      preferences: {
        deviceName: defaultDeviceName,
        defaultTrustDuration: 'TWENTY_FOUR_HOURS',
        streamQualityPreset: 'AUTO_ADAPTIVE',
        defaultTouchMode: 'DIRECT_TOUCH',
        autoReconnectTrusted: true,
        autoHostOnLan: true,
        autoApproveSameLan: true,
        themePreference: 'DARK',
        pcFileAccessScope: 'HOME_DIRECTORY',
        osControlEnabled: true,
      },
      screenTimePolicy: {
        dailyLimitMinutes: 120,
        downtimeEnabled: false,
        blockedPackages: [],
      },
      anytimeMobile: {
        enabled: true,
        accessPin: generateSixDigitPin(),
        autoApproveTrusted: true,
        autoApproveSameLan: true,
        trustedDevices: [],
      },
    };
    this.load();
  }

  private load() {
    if (!fs.existsSync(this.dbPath)) {
      this.save();
      return;
    }
    try {
      const parsed = JSON.parse(fs.readFileSync(this.dbPath, 'utf8')) as Partial<LocalDatabaseState>;
      this.state = {
        ...this.state,
        ...parsed,
        preferences: { ...this.state.preferences, ...(parsed.preferences || {}) },
        screenTimePolicy: { ...this.state.screenTimePolicy, ...(parsed.screenTimePolicy || {}) },
        anytimeMobile: { ...this.state.anytimeMobile, ...(parsed.anytimeMobile || {}) },
      };
    } catch {
      // keep defaults if unreadable
    }
  }

  public save() {
    fs.writeFileSync(this.dbPath, JSON.stringify(this.state, null, 2), 'utf8');
  }
}
