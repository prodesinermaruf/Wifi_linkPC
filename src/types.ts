export type DevicePlatform =
  | 'ANDROID_PHONE'
  | 'ANDROID_TABLET'
  | 'ANDROID_DEX'
  | 'DESKTOP';

export type AccountRole = 'LOGGED_OUT' | 'NORMAL' | 'ADVANCED';

export type TrustDurationKey =
  | 'ONE_HOUR'
  | 'TWENTY_FOUR_HOURS'
  | 'SEVEN_DAYS'
  | 'UNTIL_REVOKED';

export type TrustStatus =
  | 'UNTRUSTED'
  | 'TRUSTED_ACTIVE'
  | 'TRUST_EXPIRED'
  | 'REVOKED';

export type ThemePreference = 'SYSTEM' | 'DARK' | 'LIGHT';

export type StreamQualityPreset =
  | 'AUTO_ADAPTIVE'
  | 'LOW_LATENCY_720P'
  | 'CRISP_1080P';

export type TouchControlMode = 'DIRECT_TOUCH' | 'TRACKPAD_CURSOR';

export type SpeedTestPhase =
  | 'IDLE'
  | 'MEASURING_PING'
  | 'MEASURING_DOWNLOAD'
  | 'MEASURING_UPLOAD'
  | 'COMPLETED'
  | 'FAILED';

export type SystemActionType =
  | 'BACK'
  | 'HOME'
  | 'RECENTS'
  | 'LOCK_SCREEN'
  | 'NOTIFICATIONS'
  | 'POWER_DIALOG'
  | 'VOLUME_UP'
  | 'VOLUME_DOWN'
  | 'VOLUME_MUTE';

export type AudioSourceMode = 'DEVICE_PLAYBACK' | 'MICROPHONE';

export interface AuthenticatedUser {
  username: string;
  role: AccountRole;
  createdAtMs: number;
  isLocalOnly: boolean;
}

export interface LiveSpeedState {
  phase: SpeedTestPhase;
  progress: number;
  pingMs: number | null;
  jitterMs: number | null;
  downloadMbps: number | null;
  uploadMbps: number | null;
  endpointLabel: string;
  errorMessage: string | null;
  lastMeasuredAtMs: number | null;
}

export interface SpeedTestRecord {
  id: string;
  username: string;
  downloadMbps: number;
  uploadMbps: number;
  pingMs: number;
  jitterMs: number;
  transportLabel: string;
  endpointLabel: string;
  measuredAtMs: number;
}

export type NetworkConnectionKind =
  | 'WIFI'
  | 'MOBILE_HOTSPOT'
  | 'ETHERNET_LAN'
  | 'USB_TETHER'
  | 'LOOPBACK';

export interface NetworkInterfaceDetail {
  name: string;
  address: string;
  netmask: string;
  family: 'IPv4' | 'IPv6';
  mac: string;
  internal: boolean;
  cidr: string | null;
  connectionKind: NetworkConnectionKind;
  broadcastAddress: string | null;
}

export interface NetworkDiagnosticsInfo {
  isInternetAvailable: boolean;
  isValidatedInternet: boolean;
  isWifiOrLanConnected: boolean;
  hotspotDetected: boolean;
  connectionKind: NetworkConnectionKind;
  transportLabel: string;
  localIpv4: string | null;
  subnetBroadcast: string | null;
  interfaceName: string | null;
  hostname: string;
  platform: string;
  arch: string;
  uptimeSeconds: number;
  dnsServers: string[];
  interfaces: NetworkInterfaceDetail[];
}

export interface TrustedPeerRecord {
  peerId: string;
  deviceName: string;
  platform: DevicePlatform;
  fingerprint: string;
  host: string;
  port: number;
  durationKey: TrustDurationKey;
  trustedAtMs: number;
  expiresAtMs: number | null;
  isRevoked: boolean;
}

export interface ConnectionHistoryRecord {
  id: string;
  peerId: string;
  peerName: string;
  platform: DevicePlatform;
  host: string;
  port: number;
  sessionRole: 'CONTROLLER' | 'HOST';
  startedAtMs: number;
  endedAtMs: number;
  outcome: string;
}

export interface DiscoveredPeer {
  peerId: string;
  deviceName: string;
  platform: DevicePlatform;
  host: string;
  port: number;
  fingerprint: string;
  trustStatus: TrustStatus;
  trustExpiresAtMs: number | null;
  lastSeenMs: number;
  discoverySource: 'UDP_LAN' | 'MDNS' | 'SUBNET_SCAN' | 'WS_BRIDGE' | 'MANUAL';
  connectionKind?: NetworkConnectionKind;
}

export interface SessionMetrics {
  peerId: string;
  peerName: string;
  peerPlatform: DevicePlatform;
  peerFingerprint: string;
  host: string;
  port: number;
  rttMs: number;
  fps: number;
  bitrateKbps: number;
  streamWidth: number;
  streamHeight: number;
  tlsProtocol: string;
  isScreenReceiving: boolean;
  remoteInputReady: boolean;
  batteryPercent: number | null;
  activeAppName: string | null;
  controlSupport?: string | null;
  controlNote?: string | null;
}

export type RemoteConnectionState =
  | { status: 'IDLE' }
  | { status: 'DISCOVERING' }
  | { status: 'CONNECTING'; peerName: string; host: string; attempt: number }
  | {
      status: 'PAIRING_REQUIRED';
      peerId: string;
      peerName: string;
      host: string;
      port: number;
      fingerprint: string;
      platform: DevicePlatform;
      errorMessage?: string;
    }
  | { status: 'AWAITING_APPROVAL'; peerName: string; fingerprint: string }
  | { status: 'CONNECTED'; metrics: SessionMetrics }
  | {
      status: 'RECONNECTING';
      peerName: string;
      attempt: number;
      nextRetryInMs: number;
      reason: string;
    }
  | { status: 'ERROR'; message: string };

export interface RemoteSlotSnapshot {
  slotIndex: number;
  state: RemoteConnectionState;
}

export interface IncomingPairingRequest {
  peerId: string;
  peerName: string;
  platform: DevicePlatform;
  fingerprint: string;
  remoteAddress: string;
  pinMatched: boolean;
}

export interface HostClientInfo {
  peerId: string;
  deviceName: string;
  platform: DevicePlatform;
  remoteAddress: string;
  connectedAtMs: number;
  rttMs: number;
}

export interface RemoteFileEntry {
  name: string;
  relativePath: string;
  isDirectory: boolean;
  sizeBytes: number;
  lastModifiedMs: number;
  mimeType: string | null;
}

export interface FilePreviewData {
  relativePath: string;
  fileName: string;
  textPreview: string | null;
  imageDataUrl: string | null;
  mimeType: string | null;
  sizeBytes: number;
  error: string | null;
}

export interface InstalledAppSummary {
  packageName: string;
  appName: string;
  isSystemApp: boolean;
  dailyMinutesUsed: number;
}

export interface ScreenTimePolicy {
  dailyLimitMinutes: number;
  downtimeEnabled: boolean;
  blockedPackages: string[];
}

export interface AudioRecordingItem {
  name: string;
  sizeBytes: number;
  createdAtMs: number;
  mimeType: string;
}

export interface RemoteAudioState {
  enabled: boolean;
  source: AudioSourceMode;
  muted: boolean;
  liveLevel: number;
  sampleRateHz: number;
  error?: string | null;
}

export interface MicStreamState {
  active: boolean;
  muted: boolean;
  level: number;
  sampleRateHz: number;
  error: string | null;
}

export type PcFileAccessScope = 'FULL_SYSTEM' | 'HOME_DIRECTORY' | 'SHARED_ONLY';

export interface DesktopQuickRoot {
  label: string;
  relativePath: string;
}

export interface DesktopCapabilitiesInfo {
  platform: string;
  displayServer: 'x11' | 'wayland' | 'windows' | 'macos' | 'headless';
  hasGuiSession: boolean;
  osPointerAvailable: boolean;
  osKeyboardAvailable: boolean;
  osScreenCaptureAvailable: boolean;
  nativeScreenSharing: boolean;
  osControlEnabled: boolean;
  inputBackend: string | null;
  screenBackend: string | null;
  pointerError?: string | null;
  keyboardError?: string | null;
  screenError?: string | null;
  uinputWritable?: boolean;
  ydotooldRunning?: boolean;
  setupHints?: string[];
  fileAccessScope: PcFileAccessScope;
  fileRootPath: string;
  quickRoots: DesktopQuickRoot[];
}

export interface DesktopPreferences {
  deviceName: string;
  defaultTrustDuration: TrustDurationKey;
  streamQualityPreset: StreamQualityPreset;
  defaultTouchMode: TouchControlMode;
  autoReconnectTrusted: boolean;
  autoHostOnLan: boolean;
  autoApproveSameLan: boolean;
  themePreference: ThemePreference;
  pcFileAccessScope?: PcFileAccessScope;
  osControlEnabled?: boolean;
}

export interface DesktopIdentityInfo {
  peerId: string;
  fingerprint: string;
  deviceName: string;
}

export interface ProtocolLogEntry {
  id: string;
  direction: 'IN' | 'OUT';
  channel: 'TLS_WIRE' | 'WS_RELAY' | 'UDP_LAN';
  type: string;
  summary: string;
  timestampMs: number;
}

export interface TrustedMobileToken {
  token: string;
  deviceName: string;
  platform: string;
  pairedAtMs: number;
  lastActiveMs: number;
  revoked: boolean;
}

export interface AnytimeMobileState {
  enabled: boolean;
  accessPin: string;
  autoApproveTrusted: boolean;
  autoApproveSameLan: boolean;
  trustedDevices: TrustedMobileToken[];
  connectedMobiles: {
    sessionId: string;
    deviceName: string;
    platform: string;
    ip: string;
    connectedAtMs: number;
  }[];
}

export type SpecialKeyName =
  | 'ENTER'
  | 'BACKSPACE'
  | 'TAB'
  | 'ESCAPE'
  | 'SPACE'
  | 'UP'
  | 'DOWN'
  | 'LEFT'
  | 'RIGHT'
  | 'DELETE'
  | 'HOME'
  | 'END';

export type MobileCommandPayload =
  | { kind: 'cursor_move'; xNorm: number; yNorm: number }
  | { kind: 'cursor_click'; xNorm: number; yNorm: number; button: 'left' | 'right' }
  | { kind: 'scroll'; deltaY: number; deltaX?: number; xNorm?: number; yNorm?: number }
  | { kind: 'key_text'; text: string }
  | { kind: 'special_key'; key: SpecialKeyName }
  | { kind: 'clipboard_push'; text: string }
  | {
      kind: 'switch_tab';
      tab: 'speed' | 'history' | 'network' | 'remote' | 'host' | 'account';
    }
  | { kind: 'run_speed_test' }
  | { kind: 'system_action'; action: SystemActionType };

export interface PeerProbeResult {
  host: string;
  port: number;
  reachable: boolean;
  rttMs: number | null;
  error?: string;
}

export interface AppToast {
  id: string;
  kind: 'info' | 'success' | 'error';
  title: string;
  detail?: string;
}

export interface DesktopDownloadInfo {
  localIpv4: string;
  port: number;
  hostPort: number;
  serverPlatform: string;
  serverArch: string;
  nodeVersion: string;
}

export interface AutoConnectLanResult {
  ok: boolean;
  alreadyConnected?: boolean;
  matchedPeer?: DiscoveredPeer | null;
  message?: string;
}


