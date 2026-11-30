import {
  Activity,
  AlertCircle,
  AppWindow,
  ArrowDown,
  ArrowLeftRight,
  ArrowUp,
  Check,
  ChevronDown,
  Clock,
  Copy,
  Download,
  ExternalLink,
  Eye,
  FileArchive,
  FileAudio,
  FileCode2,
  FileImage,
  FilePlus2,
  FileText,
  Filter,
  Folder,
  FolderPlus,
  Headphones,
  History,
  Laptop,
  LayoutGrid,
  List,
  Mic,
  MicOff,
  Monitor,
  MonitorSmartphone,
  MonitorUp,
  Pencil,
  PhoneOff,
  QrCode,
  RefreshCw,
  Search,
  Send,
  Settings,
  Shield,
  Smartphone,
  Square,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
  Wifi,
  X,
} from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import type {
  AudioRecordingItem,
  AudioSourceMode,
  ConnectionHistoryRecord,
  DesktopCapabilitiesInfo,
  DesktopPreferences,
  DesktopQuickRoot,
  DiscoveredPeer,
  FilePreviewData,
  HostClientInfo,
  InstalledAppSummary,
  MicStreamState,
  PcFileAccessScope,
  ProtocolLogEntry,
  RemoteAudioState,
  RemoteConnectionState,
  RemoteFileEntry,
  ScreenTimePolicy,
  StreamQualityPreset,
  SystemActionType,
  TouchControlMode,
  TrustDurationKey,
  TrustedPeerRecord,
} from '../types';
import {
  categorizeFile,
  formatBytes,
  formatClockTime,
  formatRelativeFileTime,
} from '../utils/format';
import type { SlotVideoDimensions } from '../utils/h264Decoder';
import { PageHeaderBanner, PageStatusBanner } from './PageBannerFooter';
import { QrCodeBox } from './QrCodeBox';
import { ScreenControlSurface } from './ScreenControlSurface';

export type RemoteSubTab = 'devices' | 'files' | 'audio' | 'controls' | 'trusted';

interface RemoteDashboardViewProps {
  activeSubTab?: RemoteSubTab;
  onChangeSubTab?: (tab: RemoteSubTab) => void;
  requestedModal?: 'qr' | null;
  onClearRequestedModal?: () => void;
  preferences: DesktopPreferences;
  discoveredPeers: DiscoveredPeer[];
  lanScanning: boolean;
  trustedPeers: TrustedPeerRecord[];
  connectionHistory: ConnectionHistoryRecord[];
  remoteState: RemoteConnectionState;
  remoteSlots?: RemoteConnectionState[];
  activeRemoteSlot?: number;
  slotScreenFrames?: (string | null)[];
  slotVideoDimensions?: SlotVideoDimensions[];
  latestScreenFrame?: string | null;
  hostDiscoverable: boolean;
  hostPort: number | null;
  hostPin?: string;
  hostPairingQrUri?: string | null;
  hostSharingScreen?: boolean;
  hostStreamStats?: {
    fps: number;
    width: number;
    height: number;
    mode: 'screen' | 'window' | 'workspace' | null;
  };
  hostActiveClient?: HostClientInfo | null;
  onStartHostScreenShare?: (mode?: 'screen' | 'window' | 'workspace') => void;
  onStopHostScreenShare?: () => void;
  onRegisterSlotCanvas?: (slotIndex: number, canvas: HTMLCanvasElement) => void;
  onUnregisterSlotCanvas?: (slotIndex: number, canvas: HTMLCanvasElement) => void;
  onCaptureSlotScreenshot?: (slotIndex: number) => string | null;
  localIpv4?: string;
  onToggleHostDiscoverable?: (discoverable: boolean) => Promise<void> | void;
  onRotateHostPin?: () => Promise<void> | void;
  capabilities?: DesktopCapabilitiesInfo | null;
  localFiles: RemoteFileEntry[];
  localPath: string;
  localFileMeta?: {
    rootLabel: string;
    fileRootPath: string;
    fileAccessScope: PcFileAccessScope;
    quickRoots: DesktopQuickRoot[];
  } | null;
  remoteFiles: RemoteFileEntry[];
  remotePath: string;
  remoteFileMeta?: {
    rootLabel: string;
    isInternalStorage: boolean;
    freeBytes: number | null;
    totalBytes: number | null;
    error: string | null;
  } | null;
  filePreview: FilePreviewData | null;
  remoteFilePreview: FilePreviewData | null;
  installedApps: InstalledAppSummary[];
  screenTimePolicy: ScreenTimePolicy;
  recordings: AudioRecordingItem[];
  audioState: RemoteAudioState;
  micStream?: MicStreamState;
  protocolLogs: ProtocolLogEntry[];
  onRescanLan: () => void;
  onAutoConnectLan?: (options?: { slotIndex?: number; connectAll?: boolean }) => Promise<void> | void;
  onSelectRemoteSlot?: (slotIndex: number) => void;
  onConnectManual: (params: {
    peerId?: string;
    deviceName?: string;
    platform?: string;
    host: string;
    port: number;
    pin?: string;
    durationKey: TrustDurationKey;
    slotIndex?: number;
  }) => void;
  onConnectQrUri: (
    uri: string,
    duration: TrustDurationKey,
    slotIndex?: number
  ) => Promise<{ ok: boolean; error?: string }>;
  onSubmitPin: (pin: string, duration: TrustDurationKey, slotIndex?: number) => void;
  onDisconnect: (slotIndex?: number) => void;
  onDisconnectAll?: () => void;
  onOpenViewer: (viewOnly: boolean) => void;
  onOpenHostMode: () => void;
  onUpdatePeerDuration: (peerId: string, duration: TrustDurationKey) => void;
  onRevokePeer: (peerId: string) => void;
  onDeleteTrustedPeer: (peerId: string) => void;
  onClearConnectionHistory: () => void;
  onUpdatePreferences: (patch: Partial<DesktopPreferences>) => void;
  onRefreshFiles: (relPath: string) => void;
  onCreateFolder: (name: string) => void;
  onCreateNote: (name: string, content: string) => void;
  onUploadFiles: (files: FileList | File[]) => void;
  onRenameFile: (relPath: string, newName: string) => Promise<boolean>;
  onBatchDeleteFiles: (paths: string[]) => Promise<void>;
  onDeleteFile: (relPath: string) => void;
  onPreviewFile: (relPath: string) => void;
  onDismissPreview: () => void;
  onRefreshRemoteFiles: (relPath: string) => void;
  onCreateRemoteFolder: (name: string) => void;
  onRenameRemoteFile: (relPath: string, newName: string) => Promise<boolean>;
  onPreviewRemoteFile: (relPath: string) => void;
  onDismissRemotePreview: () => void;
  onDeleteRemoteFile: (relPath: string) => void;
  onDownloadRemoteFile: (relPath: string) => void;
  onPushLocalFileToRemote: (relPath: string) => void;
  onToggleRemoteAudio: (enabled: boolean, source: AudioSourceMode) => void;
  onSetAudioMuted: (muted: boolean) => void;
  onStartMicStream?: (targetMode?: number) => void;
  onStopMicStream?: () => void;
  onToggleMicMuted?: () => void;
  onRefreshRecordings: () => void;
  onUploadRecording: (blob: Blob, filename: string) => Promise<void>;
  onDeleteRecording: (name: string) => void;
  onSaveScreenTime: (policy: ScreenTimePolicy) => void;
  onSendControl: (payload: Record<string, unknown>, slotIndex?: number) => void;
  onRequestStreamControl?: (
    slotIndex: number,
    opts?: {
      requestKeyframe?: boolean;
      preferFastUiMirror?: boolean;
      requestHighFpsCapture?: boolean;
    }
  ) => void;
  onSendSystemAction: (action: SystemActionType, slotIndex?: number) => void;
  onClearProtocolLogs: () => void;
}

export function RemoteDashboardView({
  activeSubTab,
  onChangeSubTab,
  requestedModal,
  onClearRequestedModal,
  preferences,
  discoveredPeers,
  lanScanning,
  trustedPeers,
  connectionHistory,
  remoteState,
  remoteSlots,
  activeRemoteSlot = 0,
  slotScreenFrames,
  slotVideoDimensions,
  latestScreenFrame = null,
  hostDiscoverable,
  hostPort,
  hostPin,
  hostPairingQrUri,
  hostSharingScreen = false,
  hostStreamStats,
  hostActiveClient = null,
  onStartHostScreenShare,
  onStopHostScreenShare,
  onRegisterSlotCanvas,
  onUnregisterSlotCanvas,
  onCaptureSlotScreenshot,
  localIpv4,
  onToggleHostDiscoverable,
  onRotateHostPin,
  capabilities = null,
  localFiles,
  localPath,
  localFileMeta = null,
  remoteFiles,
  remotePath,
  remoteFileMeta = null,
  filePreview,
  remoteFilePreview,
  installedApps,
  screenTimePolicy,
  recordings,
  audioState,
  micStream,
  protocolLogs,
  onRescanLan,
  onAutoConnectLan,
  onSelectRemoteSlot,
  onConnectManual,
  onConnectQrUri,
  onSubmitPin,
  onDisconnect,
  onDisconnectAll,
  onOpenViewer,
  onUpdatePeerDuration,
  onRevokePeer,
  onDeleteTrustedPeer,
  onClearConnectionHistory,
  onUpdatePreferences,
  onRefreshFiles,
  onCreateFolder,
  onCreateNote,
  onUploadFiles,
  onRenameFile,
  onBatchDeleteFiles,
  onDeleteFile,
  onPreviewFile,
  onDismissPreview,
  onRefreshRemoteFiles,
  onCreateRemoteFolder,
  onRenameRemoteFile,
  onPreviewRemoteFile,
  onDismissRemotePreview,
  onDeleteRemoteFile,
  onDownloadRemoteFile,
  onPushLocalFileToRemote,
  onToggleRemoteAudio,
  onSetAudioMuted,
  onStartMicStream,
  onStopMicStream,
  onToggleMicMuted,
  onRefreshRecordings,
  onUploadRecording,
  onDeleteRecording,
  onSaveScreenTime,
  onSendControl,
  onRequestStreamControl,
  onSendSystemAction,
  onClearProtocolLogs,
}: RemoteDashboardViewProps) {
  const [internalSubTab, setInternalSubTab] = useState<RemoteSubTab>('devices');
  const subTab = activeSubTab ?? internalSubTab;
  const setSubTab = (tab: RemoteSubTab) => {
    setInternalSubTab(tab);
    onChangeSubTab?.(tab);
  };
  void setSubTab;

  const [screenLayout, setScreenLayout] = useState<'single' | 'quad'>('single');
  const [modalTargetSlot, setModalTargetSlot] = useState<number>(activeRemoteSlot);
  const [fileSource, setFileSource] = useState<'local' | 'remote'>('local');
  const [showQrModal, setShowQrModal] = useState(false);
  const [showFullLogsModal, setShowFullLogsModal] = useState(false);
  const [qrUriInput, setQrUriInput] = useState('');
  const [qrError, setQrError] = useState<string | null>(null);
  const [copiedQrUri, setCopiedQrUri] = useState(false);
  const [pinPromptInput, setPinPromptInput] = useState('');
  const [trustDuration, setTrustDuration] = useState<TrustDurationKey>(preferences.defaultTrustDuration);

  // Logs filter & pane search state
  const [logChannelFilter, setLogChannelFilter] = useState<'ALL' | 'TLS_WIRE' | 'WS_RELAY' | 'UDP_LAN'>('ALL');
  const [logSearchQuery, setLogSearchQuery] = useState('');
  const [audioSearch, setAudioSearch] = useState('');
  const [trustedSearch, setTrustedSearch] = useState('');

  // Dual-Pane File Manager state
  const [folderDraft, setFolderDraft] = useState('');
  const [showFolderComposer, setShowFolderComposer] = useState(false);
  const [remoteFolderDraft, setRemoteFolderDraft] = useState('');
  const [showRemoteFolderComposer, setShowRemoteFolderComposer] = useState(false);
  const [showNoteModal, setShowNoteModal] = useState(false);
  const [noteName, setNoteName] = useState('');
  const [noteBody, setNoteBody] = useState('');
  const [renameTarget, setRenameTarget] = useState<{
    scope: 'local' | 'remote';
    relativePath: string;
    currentName: string;
  } | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [isDragOverLocal, setIsDragOverLocal] = useState(false);
  const [localSearch, setLocalSearch] = useState('');
  const [remoteSearch, setRemoteSearch] = useState('');
  const [localFilter, setLocalFilter] = useState<'all' | 'folders' | 'documents' | 'media'>('all');
  const [remoteFilter, setRemoteFilter] = useState<'all' | 'folders' | 'documents' | 'media'>('all');
  const [localViewMode, setLocalViewMode] = useState<'list' | 'grid'>('list');
  const [remoteViewMode, setRemoteViewMode] = useState<'list' | 'grid'>('list');
  const [localSort, setLocalSort] = useState<{ field: 'name' | 'size' | 'modified'; asc: boolean }>({
    field: 'name',
    asc: true,
  });
  const [remoteSort, setRemoteSort] = useState<{ field: 'name' | 'size' | 'modified'; asc: boolean }>({
    field: 'name',
    asc: true,
  });
  const [selectedLocalPaths, setSelectedLocalPaths] = useState<string[]>([]);
  const [selectedRemotePaths, setSelectedRemotePaths] = useState<string[]>([]);
  const [transferFeedback, setTransferFeedback] = useState<string | null>(null);
  const fileUploadRef = useRef<HTMLInputElement>(null);

  // App filter & screen time local state
  const [appFilter, setAppFilter] = useState('');
  const [dailyLimit, setDailyLimit] = useState(screenTimePolicy.dailyLimitMinutes);
  const [downtime, setDowntime] = useState(screenTimePolicy.downtimeEnabled);
  const [blockedPkgs, setBlockedPkgs] = useState<string[]>(screenTimePolicy.blockedPackages);
  const [deviceNameDraft, setDeviceNameDraft] = useState(preferences.deviceName);

  // Audio recorder state
  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [recordError, setRecordError] = useState<string | null>(null);
  const [micLevel, setMicLevel] = useState(0);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const recChunksRef = useRef<Blob[]>([]);
  const recTimerRef = useRef<number | null>(null);
  const recStreamRef = useRef<MediaStream | null>(null);

  const isRemoteConnected = remoteState.status === 'CONNECTED';

  useEffect(() => {
    setDailyLimit(screenTimePolicy.dailyLimitMinutes);
    setDowntime(screenTimePolicy.downtimeEnabled);
    setBlockedPkgs(screenTimePolicy.blockedPackages);
  }, [screenTimePolicy]);

  useEffect(() => {
    setDeviceNameDraft(preferences.deviceName);
    setTrustDuration(preferences.defaultTrustDuration);
  }, [preferences.deviceName, preferences.defaultTrustDuration]);

  useEffect(() => {
    setSelectedLocalPaths([]);
  }, [localPath]);

  useEffect(() => {
    setSelectedRemotePaths([]);
  }, [remotePath]);

  useEffect(() => {
    if (requestedModal === 'qr') {
      setShowQrModal(true);
      onClearRequestedModal?.();
    }
  }, [requestedModal, onClearRequestedModal]);

  useEffect(() => {
    if (subTab === 'files' && isRemoteConnected) {
      onRefreshRemoteFiles(remotePath);
    }
  }, [subTab, isRemoteConnected, remotePath, onRefreshRemoteFiles]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (renameTarget) setRenameTarget(null);
      else if (filePreview || remoteFilePreview) {
        if (remoteFilePreview) onDismissRemotePreview();
        if (filePreview) onDismissPreview();
      } else if (showNoteModal) setShowNoteModal(false);
      else if (showQrModal) setShowQrModal(false);
      else if (showFullLogsModal) setShowFullLogsModal(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    filePreview,
    onDismissPreview,
    onDismissRemotePreview,
    remoteFilePreview,
    renameTarget,
    showFullLogsModal,
    showNoteModal,
    showQrModal,
  ]);

  useEffect(() => {
    return () => {
      if (recTimerRef.current) window.clearInterval(recTimerRef.current);
      recStreamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const processPaneEntries = (
    entries: RemoteFileEntry[],
    query: string,
    filterType: 'all' | 'folders' | 'documents' | 'media',
    sort: { field: 'name' | 'size' | 'modified'; asc: boolean }
  ) => {
    const q = query.trim().toLowerCase();
    const filtered = entries.filter((entry) => {
      if (q && !entry.name.toLowerCase().includes(q)) return false;
      if (filterType === 'folders') return entry.isDirectory;
      if (filterType === 'documents') return !entry.isDirectory && categorizeFile('', entry.name) === 'documents';
      if (filterType === 'media') return !entry.isDirectory && categorizeFile('', entry.name) === 'media';
      return true;
    });

    return [...filtered].sort((a, b) => {
      if (a.isDirectory !== b.isDirectory) return a.isDirectory ? -1 : 1;
      let cmp = 0;
      if (sort.field === 'name') {
        cmp = a.name.localeCompare(b.name);
      } else if (sort.field === 'size') {
        cmp = a.sizeBytes - b.sizeBytes;
      } else {
        cmp = a.lastModifiedMs - b.lastModifiedMs;
      }
      return sort.asc ? cmp : -cmp;
    });
  };

  const processedLocalFiles = useMemo(
    () => processPaneEntries(localFiles, localSearch, localFilter, localSort),
    [localFiles, localSearch, localFilter, localSort]
  );

  const processedRemoteFiles = useMemo(
    () => processPaneEntries(remoteFiles, remoteSearch, remoteFilter, remoteSort),
    [remoteFiles, remoteSearch, remoteFilter, remoteSort]
  );

  const localTotalBytes = useMemo(
    () => processedLocalFiles.reduce((acc, e) => acc + (e.isDirectory ? 0 : e.sizeBytes), 0),
    [processedLocalFiles]
  );

  const remoteTotalBytes = useMemo(
    () => processedRemoteFiles.reduce((acc, e) => acc + (e.isDirectory ? 0 : e.sizeBytes), 0),
    [processedRemoteFiles]
  );

  const filteredApps = useMemo(() => {
    const q = appFilter.trim().toLowerCase();
    if (!q) return installedApps;
    return installedApps.filter(
      (a) => a.appName.toLowerCase().includes(q) || a.packageName.toLowerCase().includes(q)
    );
  }, [installedApps, appFilter]);

  const activePreview = remoteFilePreview || filePreview;
  const dismissActivePreview = () => {
    if (remoteFilePreview) onDismissRemotePreview();
    if (filePreview) onDismissPreview();
  };

  const handleBidirectionalTransfer = () => {
    if (!isRemoteConnected) {
      onAutoConnectLan?.({ slotIndex: activeRemoteSlot });
      setTransferFeedback('Scanning same Wi-Fi / LAN to auto-connect remote device…');
      window.setTimeout(() => setTransferFeedback(null), 2600);
      return;
    }
    if (selectedLocalPaths.length > 0) {
      selectedLocalPaths.forEach((rel) => {
        const entry = localFiles.find((f) => f.relativePath === rel);
        if (entry && !entry.isDirectory) onPushLocalFileToRemote(rel);
      });
      setTransferFeedback(`Pushed ${selectedLocalPaths.length} item(s) to remote device.`);
      setSelectedLocalPaths([]);
      window.setTimeout(() => setTransferFeedback(null), 2600);
      return;
    }
    if (selectedRemotePaths.length > 0) {
      selectedRemotePaths.forEach((rel) => {
        const entry = remoteFiles.find((f) => f.relativePath === rel);
        if (entry && !entry.isDirectory) onDownloadRemoteFile(rel);
      });
      setTransferFeedback(`Pulled ${selectedRemotePaths.length} item(s) to desktop storage.`);
      setSelectedRemotePaths([]);
      window.setTimeout(() => setTransferFeedback(null), 2600);
      return;
    }
    setTransferFeedback('Select one or more files with checkboxes to transfer between devices.');
    window.setTimeout(() => setTransferFeedback(null), 2600);
  };

  const handleQrSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setQrError(null);
    const res = await onConnectQrUri(qrUriInput.trim(), trustDuration, modalTargetSlot);
    if (!res.ok) {
      setQrError(res.error || 'Invalid wifilink://pair URI.');
    } else {
      setShowQrModal(false);
      setQrUriInput('');
    }
  };

  const toggleBlockedPkg = (pkg: string) => {
    setBlockedPkgs((prev) =>
      prev.includes(pkg) ? prev.filter((p) => p !== pkg) : [...prev, pkg]
    );
  };

  const startDesktopRecording = async () => {
    setRecordError(null);
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error('Browser microphone capture is unavailable in this context.');
      }
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      recStreamRef.current = stream;

      const mime = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm')
        ? 'audio/webm'
        : '';

      const recorder = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
      recChunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) recChunksRef.current.push(ev.data);
      };
      recorder.onstop = async () => {
        const type = recorder.mimeType || 'audio/webm';
        const ext = type.includes('ogg') ? 'ogg' : type.includes('mp4') ? 'm4a' : 'webm';
        const blob = new Blob(recChunksRef.current, { type });
        const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
        await onUploadRecording(blob, `wifilink-rec-${stamp}.${ext}`);
        stream.getTracks().forEach((t) => t.stop());
        recStreamRef.current = null;
        setMicLevel(0);
      };

      try {
        const ctx = new AudioContext();
        const src = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        src.connect(analyser);
        const data = new Uint8Array(analyser.frequencyBinCount);
        const tick = () => {
          if (recorder.state !== 'recording') {
            ctx.close().catch(() => {});
            return;
          }
          analyser.getByteTimeDomainData(data);
          let peak = 0;
          for (let i = 0; i < data.length; i++) {
            const v = Math.abs(data[i] - 128) / 128;
            if (v > peak) peak = v;
          }
          setMicLevel(Math.min(1, peak * 2.4));
          requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      } catch {
        // optional meter
      }

      recorderRef.current = recorder;
      recorder.start(250);
      setIsRecording(true);
      setRecordSeconds(0);
      if (recTimerRef.current) window.clearInterval(recTimerRef.current);
      recTimerRef.current = window.setInterval(() => {
        setRecordSeconds((s) => s + 1);
      }, 1000);
    } catch (err) {
      setRecordError(err instanceof Error ? err.message : 'Unable to start audio capture.');
    }
  };

  const stopDesktopRecording = () => {
    if (recTimerRef.current) {
      window.clearInterval(recTimerRef.current);
      recTimerRef.current = null;
    }
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    }
    setIsRecording(false);
  };

  return (
    <div className="slide-enter flex-1 h-full min-h-0 flex flex-col gap-3 overflow-hidden">

      {/* Active Remote Session Banner on Non-Screen Tabs */}
      {subTab !== 'devices' && remoteState.status !== 'IDLE' && (
        <section className="wl-pane shrink-0">
          <div className="px-5 py-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
            {remoteState.status === 'CONNECTED' ? (
              <>
                <div className="space-y-1 min-w-0">
                  <p className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
                    Encrypted Session Connected · {remoteState.metrics.tlsProtocol}
                    {remoteState.metrics.activeAppName ? ` · Active App: ${remoteState.metrics.activeAppName}` : ''}
                  </p>
                  <h3 className="text-base font-semibold text-slate-900 dark:text-white truncate">
                    {remoteState.metrics.peerName}
                  </h3>
                  <p className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                    {remoteState.metrics.host}:{remoteState.metrics.port} · RTT {remoteState.metrics.rttMs} ms ·{' '}
                    {remoteState.metrics.peerPlatform}
                    {remoteState.metrics.batteryPercent !== null
                      ? ` · Battery ${remoteState.metrics.batteryPercent}%`
                      : ''}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onOpenViewer(false)}
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-xl wl-btn-primary whitespace-nowrap shrink-0"
                  >
                    <Monitor className="w-3.5 h-3.5" />
                    Open Remote Control
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenViewer(true)}
                    className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-xl wl-btn-secondary whitespace-nowrap shrink-0"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    View Only
                  </button>
                  <button
                    type="button"
                    onClick={() => onDisconnect(activeRemoteSlot)}
                    className="px-3.5 py-2 text-xs font-semibold rounded-xl bg-red-600 text-white hover:bg-red-700 transition-colors whitespace-nowrap shrink-0"
                  >
                    Disconnect
                  </button>
                </div>
              </>
            ) : remoteState.status === 'PAIRING_REQUIRED' ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  onSubmitPin(pinPromptInput, trustDuration, activeRemoteSlot);
                }}
                className="w-full flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div>
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">
                    PIN Required for {remoteState.peerName}
                  </p>
                  <p className="text-xs font-mono text-slate-500 dark:text-slate-400">
                    {remoteState.host}:{remoteState.port} · FP: {remoteState.fingerprint.slice(0, 26)}…
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={pinPromptInput}
                    onChange={(e) => setPinPromptInput(e.target.value)}
                    placeholder="6-digit PIN"
                    maxLength={6}
                    required
                    className="w-32 px-3 py-1.5 text-sm font-mono rounded-lg border border-slate-300 dark:border-[#22304A] bg-slate-50 dark:bg-[#0B1120] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#2B7FFF]"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2 text-xs font-semibold rounded-xl wl-btn-primary whitespace-nowrap shrink-0"
                  >
                    Authenticate
                  </button>
                  <button
                    type="button"
                    onClick={() => onDisconnect(activeRemoteSlot)}
                    className="px-3.5 py-2 text-xs font-semibold rounded-xl wl-btn-secondary whitespace-nowrap shrink-0"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            ) : (
              <div className="w-full flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">
                    {remoteState.status === 'CONNECTING' && `Connecting to ${remoteState.peerName}...`}
                    {remoteState.status === 'AWAITING_APPROVAL' &&
                      `Waiting for approval on ${remoteState.peerName}...`}
                    {remoteState.status === 'ERROR' && remoteState.message}
                    {remoteState.status === 'RECONNECTING' &&
                      `Reconnecting to ${remoteState.peerName} (Attempt ${remoteState.attempt})...`}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onDisconnect(activeRemoteSlot)}
                  className="px-3.5 py-2 text-xs font-semibold rounded-xl wl-btn-secondary whitespace-nowrap shrink-0"
                >
                  Dismiss
                </button>
              </div>
            )}
          </div>
        </section>
      )}

      {/* Sub-Tab 1: Live Screen View & Control (1 Screen + 4 Tabs + 4-Device Quad Monitor) */}
      {subTab === 'devices' && (() => {
        const slots: RemoteConnectionState[] = remoteSlots && remoteSlots.length === 4
          ? remoteSlots
          : [remoteState, { status: 'IDLE' }, { status: 'IDLE' }, { status: 'IDLE' }];
        const frames: (string | null)[] = slotScreenFrames && slotScreenFrames.length === 4
          ? slotScreenFrames
          : [latestScreenFrame, null, null, null];

        const connectedCount = slots.filter((s) => s.status === 'CONNECTED').length;
        const activeSlotState = slots[activeRemoteSlot] || { status: 'IDLE' };
        const activeConnectedName =
          activeSlotState.status === 'CONNECTED'
            ? activeSlotState.metrics.peerName
            : connectedCount > 0
            ? `${connectedCount} Screen${connectedCount > 1 ? 's' : ''} Active`
            : null;
        const activeConnectedPlatform =
          activeSlotState.status === 'CONNECTED' ? activeSlotState.metrics.peerPlatform : null;

        const connectPeerToSlot = (peer: DiscoveredPeer, slotIdx: number) => {
          onSelectRemoteSlot?.(slotIdx);
          onConnectManual({
            peerId: peer.peerId,
            deviceName: peer.deviceName,
            platform: peer.platform,
            host: peer.host,
            port: peer.port,
            durationKey: preferences.defaultTrustDuration,
            slotIndex: slotIdx,
          });
        };

        const openQrForSlot = (slotIdx: number) => {
          setModalTargetSlot(slotIdx);
          setShowQrModal(true);
        };

        return (
          <div className="flex-1 min-h-0 flex flex-col gap-3 overflow-hidden">
            <PageHeaderBanner
              icon={MonitorSmartphone}
              title="Screen View & Control"
              subtitle="Tap to connect 1 screen, switch across 4 device tabs, or control all 4 devices together"
              connectedPeerName={activeConnectedName}
              connectedPeerPlatform={activeConnectedPlatform}
              hostDiscoverable={hostDiscoverable}
              onDeviceCardClick={() =>
                activeSlotState.status === 'CONNECTED'
                  ? onOpenViewer(false)
                  : onAutoConnectLan?.({ slotIndex: activeRemoteSlot })
              }
            />

            {/* Screen Mode Switcher + 4 Device Tabs + 1-Tap Connect Bar */}
            <div className="shrink-0 flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-2">
                {/* 1 Screen vs 4 Screens Quad Switcher */}
                <div className="inline-flex items-center p-1 rounded-xl border border-slate-200 dark:border-[#22304A] bg-white dark:bg-[#0D1628]">
                  <button
                    type="button"
                    onClick={() => setScreenLayout('single')}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg transition-all whitespace-nowrap shrink-0 ${
                      screenLayout === 'single'
                        ? 'wl-btn-primary'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <Monitor className="w-3.5 h-3.5" />
                    1 Screen
                  </button>
                  <button
                    type="button"
                    onClick={() => setScreenLayout('quad')}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg transition-all whitespace-nowrap shrink-0 ${
                      screenLayout === 'quad'
                        ? 'wl-btn-primary'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <LayoutGrid className="w-3.5 h-3.5" />
                    4 Screens ({connectedCount}/4)
                  </button>
                </div>

                {/* 4 Clickable Device Tabs */}
                <div className="inline-flex flex-wrap items-center gap-1.5">
                  {[0, 1, 2, 3].map((slotIdx) => {
                    const st = slots[slotIdx];
                    const isFocused = screenLayout === 'single' && activeRemoteSlot === slotIdx;
                    const dotColor =
                      st.status === 'CONNECTED'
                        ? 'bg-emerald-400'
                        : st.status === 'CONNECTING' ||
                          st.status === 'PAIRING_REQUIRED' ||
                          st.status === 'AWAITING_APPROVAL'
                        ? 'bg-amber-400 animate-pulse'
                        : st.status === 'ERROR'
                        ? 'bg-red-400'
                        : 'bg-slate-400';
                    const tabLabel =
                      st.status === 'CONNECTED' ? st.metrics.peerName : `Tab ${slotIdx + 1}`;

                    return (
                      <button
                        key={slotIdx}
                        type="button"
                        onClick={() => {
                          onSelectRemoteSlot?.(slotIdx);
                          setScreenLayout('single');
                        }}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl border transition-all whitespace-nowrap shrink-0 ${
                          isFocused
                            ? 'wl-btn-primary border-transparent'
                            : 'wl-btn-secondary'
                        }`}
                      >
                        <span className={`w-2 h-2 rounded-full ${dotColor}`} />
                        <span className="max-w-[96px] truncate">{tabLabel}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Quick Connect Actions (Auto-Connect, Display Share & QR) */}
              <div className="flex flex-wrap items-center gap-2">
                {onAutoConnectLan && (
                  <button
                    type="button"
                    disabled={lanScanning}
                    onClick={() =>
                      screenLayout === 'quad'
                        ? onAutoConnectLan({ connectAll: true })
                        : onAutoConnectLan({ slotIndex: activeRemoteSlot })
                    }
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl wl-btn-primary disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    <Wifi className="w-3.5 h-3.5" />
                    {screenLayout === 'quad' ? 'Connect All 4' : 'Tap to Connect'}
                  </button>
                )}

                {onStartHostScreenShare && onStopHostScreenShare && (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        hostSharingScreen
                          ? onStopHostScreenShare()
                          : onStartHostScreenShare('screen')
                      }
                      className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl whitespace-nowrap shrink-0 ${
                        hostSharingScreen
                          ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                          : 'wl-btn-secondary'
                      }`}
                      title={
                        hostActiveClient
                          ? `Controller connected: ${hostActiveClient.deviceName}`
                          : 'Share this desktop display to connected Android/Desktop viewers'
                      }
                    >
                      <MonitorUp className="w-3.5 h-3.5" />
                      {hostSharingScreen
                        ? hostStreamStats && hostStreamStats.fps > 0
                          ? `Sharing ${hostStreamStats.fps} fps · Stop`
                          : 'Sharing Display · Stop'
                        : 'Share My Display'}
                    </button>
                    {!hostSharingScreen && (
                      <button
                        type="button"
                        onClick={() => onStartHostScreenShare('window')}
                        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl wl-btn-secondary whitespace-nowrap shrink-0"
                        title="Share a single full OS window at unthrottled 30 FPS"
                      >
                        Full Window
                      </button>
                    )}
                  </>
                )}

                {hostActiveClient && (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-mono rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/25 whitespace-nowrap shrink-0">
                    Controller: {hostActiveClient.deviceName}
                  </span>
                )}

                <button
                  type="button"
                  onClick={() => openQrForSlot(activeRemoteSlot)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl wl-btn-secondary whitespace-nowrap shrink-0"
                >
                  <QrCode className="w-3.5 h-3.5 text-slate-400" />
                  Pair QR
                </button>

                {screenLayout === 'quad' && connectedCount > 0 && onDisconnectAll && (
                  <button
                    type="button"
                    onClick={onDisconnectAll}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl bg-red-600 text-white hover:bg-red-700 whitespace-nowrap shrink-0"
                  >
                    <PhoneOff className="w-3.5 h-3.5" />
                    Disconnect All
                  </button>
                )}

                <button
                  type="button"
                  onClick={onRescanLan}
                  disabled={lanScanning}
                  className="p-2 rounded-lg wl-btn-icon"
                  title="Rescan Wi-Fi & LAN devices"
                  aria-label="Rescan Wi-Fi & LAN devices"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${lanScanning ? 'animate-spin' : ''}`} />
                </button>
              </div>
            </div>

            {/* Active Screen View: 1 Screen OR 4-Device Quad Matrix fitted cleanly in viewport */}
            {screenLayout === 'single' ? (
              <div className="flex-1 min-h-0 flex flex-col">
                <ScreenControlSurface
                  slotIndex={activeRemoteSlot}
                  slotState={activeSlotState}
                  screenFrame={frames[activeRemoteSlot]}
                  videoDimensions={slotVideoDimensions?.[activeRemoteSlot]}
                  onRegisterCanvas={onRegisterSlotCanvas}
                  onUnregisterCanvas={onUnregisterSlotCanvas}
                  onCaptureScreenshot={onCaptureSlotScreenshot}
                  touchMode={preferences.defaultTouchMode}
                  discoveredPeers={discoveredPeers}
                  lanScanning={lanScanning}
                  onAutoConnectSlot={(idx) => onAutoConnectLan?.({ slotIndex: idx })}
                  onConnectPeer={connectPeerToSlot}
                  onOpenQrForSlot={openQrForSlot}
                  onSubmitPin={(pin, idx) => onSubmitPin(pin, trustDuration, idx)}
                  onDisconnect={(idx) => onDisconnect(idx)}
                  onSendInput={(payload, idx) => onSendControl(payload, idx)}
                  onRequestStream={(idx, preferFastUiMirror) =>
                    onRequestStreamControl?.(idx, {
                      requestKeyframe: true,
                      requestHighFpsCapture: true,
                      ...(preferFastUiMirror ? { preferFastUiMirror: true } : {}),
                    })
                  }
                  onSendSystemAction={(action, idx) => onSendSystemAction(action, idx)}
                  onOpenFullscreen={(idx) => {
                    onSelectRemoteSlot?.(idx);
                    onOpenViewer(false);
                  }}
                  onToggleTouchMode={(mode) => onUpdatePreferences({ defaultTouchMode: mode })}
                  audioState={audioState}
                  onToggleAudio={onToggleRemoteAudio}
                />
              </div>
            ) : (
              <div className="flex-1 min-h-0 grid grid-cols-1 sm:grid-cols-2 grid-rows-4 sm:grid-rows-2 gap-2.5 overflow-hidden">
                {[0, 1, 2, 3].map((slotIdx) => (
                  <ScreenControlSurface
                    key={slotIdx}
                    compact
                    slotIndex={slotIdx}
                    slotState={slots[slotIdx]}
                    screenFrame={frames[slotIdx]}
                    videoDimensions={slotVideoDimensions?.[slotIdx]}
                    onRegisterCanvas={onRegisterSlotCanvas}
                    onUnregisterCanvas={onUnregisterSlotCanvas}
                    onCaptureScreenshot={onCaptureSlotScreenshot}
                    touchMode={preferences.defaultTouchMode}
                    discoveredPeers={discoveredPeers}
                    lanScanning={lanScanning}
                    onFocusSingleScreen={(idx) => {
                      onSelectRemoteSlot?.(idx);
                      setScreenLayout('single');
                    }}
                    onAutoConnectSlot={(idx) => onAutoConnectLan?.({ slotIndex: idx })}
                    onConnectPeer={connectPeerToSlot}
                    onOpenQrForSlot={openQrForSlot}
                    onSubmitPin={(pin, idx) => onSubmitPin(pin, trustDuration, idx)}
                    onDisconnect={(idx) => onDisconnect(idx)}
                    onSendInput={(payload, idx) => onSendControl(payload, idx)}
                    onRequestStream={(idx, preferFastUiMirror) =>
                      onRequestStreamControl?.(idx, {
                        requestKeyframe: true,
                        requestHighFpsCapture: true,
                        ...(preferFastUiMirror ? { preferFastUiMirror: true } : {}),
                      })
                    }
                    onSendSystemAction={(action, idx) => onSendSystemAction(action, idx)}
                  />
                ))}
              </div>
            )}

            <PageStatusBanner
              headline={
                connectedCount > 0
                  ? `${connectedCount} device screen${connectedCount > 1 ? 's' : ''} connected & interactive.`
                  : hostDiscoverable
                  ? `Ready for 1-screen or 4-device multi-screen control (TLS ${hostPort || 49152}).`
                  : 'Tap to connect 1 screen or monitor & control up to 4 devices at once.'
              }
              description="Click, swipe, scroll, inject text, and trigger system actions across 1 screen or all 4 quad devices."
              isConnected={connectedCount > 0}
              isLanReady={hostDiscoverable}
            />
          </div>
        );
      })()}

      {/* Sub-Tab 2: Dual-Pane Bidirectional File Manager matching attached UI */}
      {subTab === 'files' && (
        <div className="flex-1 min-h-0 flex flex-col gap-3 overflow-hidden">
          <PageHeaderBanner
            icon={Folder}
            title="File Manager"
            subtitle="Manage files between your desktop and remote Android device"
            connectedPeerName={
              isRemoteConnected && remoteState.status === 'CONNECTED'
                ? remoteState.metrics.peerName
                : null
            }
            connectedPeerPlatform={
              isRemoteConnected && remoteState.status === 'CONNECTED'
                ? remoteState.metrics.peerPlatform
                : null
            }
            hostDiscoverable={hostDiscoverable}
            onDeviceCardClick={() =>
              isRemoteConnected
                ? onOpenViewer(false)
                : onAutoConnectLan?.({ slotIndex: activeRemoteSlot })
            }
          />

          {/* Top Action Toolbar */}
          <div className="shrink-0 flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setFileSource('local')}
                className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-xl transition-all whitespace-nowrap shrink-0 ${
                  fileSource === 'local' ? 'wl-btn-primary' : 'wl-btn-secondary'
                }`}
              >
                <Monitor className="w-3.5 h-3.5" />
                <span>Desktop Shared</span>
                <ChevronDown className="w-3.5 h-3.5 opacity-80" />
              </button>

              <button
                type="button"
                onClick={() => {
                  setFileSource('remote');
                  if (isRemoteConnected) {
                    onRefreshRemoteFiles(remotePath);
                  } else {
                    onAutoConnectLan?.({ slotIndex: activeRemoteSlot });
                  }
                }}
                className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-xl transition-all whitespace-nowrap shrink-0 ${
                  fileSource === 'remote' && isRemoteConnected
                    ? 'wl-btn-primary'
                    : 'wl-btn-secondary'
                }`}
              >
                <Smartphone className="w-3.5 h-3.5" />
                <span>
                  {isRemoteConnected && remoteState.status === 'CONNECTED'
                    ? `Remote (${remoteState.metrics.peerName})`
                    : 'Remote Device'}
                </span>
                <ChevronDown className="w-3.5 h-3.5 opacity-80" />
              </button>

              <button
                type="button"
                onClick={() => setShowFolderComposer((v) => !v)}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-xl wl-btn-secondary whitespace-nowrap shrink-0"
              >
                <FolderPlus className="w-3.5 h-3.5 text-slate-400" />
                New folder
              </button>

              <button
                type="button"
                onClick={() => fileUploadRef.current?.click()}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-xl wl-btn-primary whitespace-nowrap shrink-0"
              >
                <Upload className="w-3.5 h-3.5" />
                Upload File
              </button>
              <input
                ref={fileUploadRef}
                type="file"
                multiple
                className="hidden"
                onChange={(e) => {
                  if (e.target.files?.length) {
                    onUploadFiles(e.target.files);
                    e.target.value = '';
                  }
                }}
              />
            </div>

            {/* Path Readout & Refresh */}
            <div className="flex items-center gap-2 text-xs font-mono text-slate-500 dark:text-slate-400">
              <select
                value={
                  localFileMeta?.fileAccessScope ??
                  preferences.pcFileAccessScope ??
                  'HOME_DIRECTORY'
                }
                onChange={(e) =>
                  onUpdatePreferences({
                    pcFileAccessScope: e.target.value as PcFileAccessScope,
                  })
                }
                aria-label="PC file access scope"
                className="px-2.5 py-1 text-[11px] font-sans font-semibold rounded-lg wl-btn-secondary whitespace-nowrap shrink-0 bg-white dark:bg-[#0D182E] text-slate-900 dark:text-white border border-slate-200 dark:border-[#1E3256]"
                title="Switch between Full System (/), PC Home (~), and ~/.wifilink/shared"
              >
                <option value="FULL_SYSTEM">Scope: Full System (/)</option>
                <option value="HOME_DIRECTORY">Scope: Home (~)</option>
                <option value="SHARED_ONLY">Scope: Shared Only</option>
              </select>
              <span className="truncate max-w-[240px]">
                {(() => {
                  const scope =
                    localFileMeta?.fileAccessScope ??
                    preferences.pcFileAccessScope ??
                    'HOME_DIRECTORY';
                  if (scope === 'FULL_SYSTEM') return `/${localPath}`;
                  if (scope === 'SHARED_ONLY') {
                    return `~/.wifilink/shared${localPath ? `/${localPath}` : ''}`;
                  }
                  return `~${localPath ? `/${localPath}` : ''}`;
                })()}
              </span>
              {localPath && (
                <button
                  type="button"
                  onClick={() => {
                    const parent = localPath.includes('/')
                      ? localPath.slice(0, localPath.lastIndexOf('/'))
                      : '';
                    onRefreshFiles(parent);
                  }}
                  className="px-2.5 py-1 text-[11px] font-sans font-semibold rounded-lg wl-btn-secondary text-blue-600 dark:text-[#60A5FA] whitespace-nowrap shrink-0"
                >
                  Up Level
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  onRefreshFiles(localPath);
                  if (isRemoteConnected) onRefreshRemoteFiles(remotePath);
                }}
                className="p-2 rounded-lg wl-btn-icon"
                aria-label="Sync storage panes"
              >
                <ExternalLink className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Inline New Folder Bar */}
          {showFolderComposer && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!folderDraft.trim()) return;
                onCreateFolder(folderDraft.trim());
                setFolderDraft('');
                setShowFolderComposer(false);
              }}
              className="wl-pane p-3 flex-row flex-wrap items-center gap-2"
            >
              <FolderPlus className="w-4 h-4 text-amber-400 shrink-0 ml-1" />
              <input
                type="text"
                autoFocus
                value={folderDraft}
                onChange={(e) => setFolderDraft(e.target.value)}
                placeholder="Enter new folder name..."
                className="flex-1 min-w-[200px] px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-[#22304A] bg-slate-50 dark:bg-[#0B1120] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#2B7FFF]"
              />
              <button
                type="submit"
                className="px-3.5 py-1.5 text-xs font-semibold rounded-lg wl-btn-primary whitespace-nowrap shrink-0"
              >
                Create Folder
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowFolderComposer(false);
                  setFolderDraft('');
                }}
                className="px-3 py-1.5 text-xs font-medium rounded-lg wl-btn-secondary whitespace-nowrap shrink-0"
              >
                Cancel
              </button>
            </form>
          )}

          {transferFeedback && (
            <div className="px-4 py-2.5 rounded-xl bg-blue-50 dark:bg-[#142544] border border-blue-200 dark:border-[#2B7FFF]/40 text-xs font-medium text-blue-700 dark:text-blue-200 flex items-center justify-between gap-2">
              <span>{transferFeedback}</span>
              <button type="button" onClick={() => setTransferFeedback(null)}>
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Dual-Pane Side-by-Side Storage Browser */}
          <div className="flex-1 min-h-0 grid grid-cols-1 xl:grid-cols-[1fr_auto_1fr] gap-3 items-stretch">
            {/* LEFT PANE: Desktop Internal Storage (Drag-and-Drop enabled) */}
            <section
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragOverLocal(true);
              }}
              onDragLeave={() => setIsDragOverLocal(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragOverLocal(false);
                if (e.dataTransfer?.files?.length) {
                  onUploadFiles(e.dataTransfer.files);
                }
              }}
              className={`wl-pane h-full min-h-0 transition-all ${
                isDragOverLocal
                  ? 'border-[#2B7FFF] ring-2 ring-[#2B7FFF]/40'
                  : fileSource === 'local'
                  ? 'border-slate-300 dark:border-[#2B3D5E]'
                  : ''
              }`}
            >
              {/* Pane Header */}
              <div className="wl-pane-header">
                <div className="flex items-center gap-3 min-w-0">
                  <Monitor className="w-5 h-5 text-slate-500 dark:text-slate-300 shrink-0" />
                  <div className="min-w-0">
                    <h2 className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                      {localFileMeta?.rootLabel || 'Desktop Internal Storage'}
                    </h2>
                    <p className="text-xs font-mono text-slate-500 dark:text-slate-400 truncate">
                      {(() => {
                        const scope =
                          localFileMeta?.fileAccessScope ??
                          preferences.pcFileAccessScope ??
                          'HOME_DIRECTORY';
                        if (scope === 'SHARED_ONLY') {
                          return `~/.wifilink/shared${localPath ? `/${localPath}` : ''}`;
                        }
                        if (scope === 'FULL_SYSTEM') {
                          const rootBase = localFileMeta?.fileRootPath || '/';
                          return rootBase === '/'
                            ? `/${localPath}`
                            : `${rootBase}${localPath ? `/${localPath}` : ''}`;
                        }
                        return `${localFileMeta?.fileRootPath || '~'}${localPath ? `/${localPath}` : ''}`;
                      })()}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onRefreshFiles(localPath)}
                    className="p-2 rounded-lg wl-btn-icon"
                    aria-label="Refresh desktop storage"
                  >
                    <RefreshCw className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowNoteModal(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg wl-btn-contrast whitespace-nowrap shrink-0"
                  >
                    <FilePlus2 className="w-3.5 h-3.5" />
                    Save Note
                  </button>
                </div>
              </div>

              {(localFileMeta?.quickRoots || capabilities?.quickRoots || []).length > 1 && (
                <div className="px-3 py-1.5 border-b border-slate-100 dark:border-[#162742] bg-slate-50/60 dark:bg-[#091224] flex flex-wrap items-center gap-1.5 shrink-0">
                  {(localFileMeta?.quickRoots || capabilities?.quickRoots || []).map((qr) => {
                    const active = localPath === qr.relativePath;
                    return (
                      <button
                        key={qr.label}
                        type="button"
                        onClick={() => onRefreshFiles(qr.relativePath)}
                        className={`px-2 py-0.5 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap ${
                          active
                            ? 'bg-[#2B82FF] text-white'
                            : 'bg-white dark:bg-[#0F1B33] text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-[#1E3256] hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        {qr.label}
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Search, Filter & View Controls */}
              <div className="wl-pane-toolbar">
                <div className="relative flex-1 min-w-0">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={localSearch}
                    onChange={(e) => setLocalSearch(e.target.value)}
                    placeholder="Search files..."
                    className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-[#22304A] bg-slate-50 dark:bg-[#0B1120] text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#2B7FFF]"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const order: ('all' | 'folders' | 'documents' | 'media')[] = [
                      'all',
                      'folders',
                      'documents',
                      'media',
                    ];
                    setLocalFilter(order[(order.indexOf(localFilter) + 1) % order.length]);
                  }}
                  title={`Filter: ${localFilter}`}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs rounded-lg whitespace-nowrap shrink-0 ${
                    localFilter !== 'all'
                      ? 'border border-[#2B7FFF] bg-blue-50 dark:bg-[#1B2A4A] text-blue-600 dark:text-[#60A5FA]'
                      : 'wl-btn-icon'
                  }`}
                >
                  <Filter className="w-3.5 h-3.5" />
                  {localFilter !== 'all' && <span className="capitalize">{localFilter}</span>}
                </button>
                <div className="inline-flex items-center p-0.5 rounded-lg border border-slate-200 dark:border-[#1D3254] bg-slate-100 dark:bg-[#081224] shrink-0">
                  <button
                    type="button"
                    onClick={() => setLocalViewMode('grid')}
                    aria-label="Desktop grid view"
                    className={`p-1.5 rounded-md transition-colors ${
                      localViewMode === 'grid'
                        ? 'bg-[#2B82FF] text-white'
                        : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <LayoutGrid className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setLocalViewMode('list')}
                    aria-label="Desktop list view"
                    className={`p-1.5 rounded-md transition-colors ${
                      localViewMode === 'list'
                        ? 'bg-[#2B82FF] text-white'
                        : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <List className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* File List or Grid */}
              <div className="flex-1 min-h-0 overflow-y-auto overflow-x-auto">
                {processedLocalFiles.length === 0 ? (
                  <div className="py-16 px-6 text-center space-y-2">
                    <p className="text-sm font-medium text-slate-900 dark:text-white">
                      {localFiles.length === 0
                        ? 'Desktop shared folder is empty'
                        : 'No matching files found'}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Upload a file, create a folder, or click Save Note above to add items.
                    </p>
                  </div>
                ) : localViewMode === 'grid' ? (
                  <div className="p-3 grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                    {processedLocalFiles.map((entry) => (
                      <div
                        key={entry.relativePath}
                        className="p-3 rounded-xl bg-slate-50 dark:bg-[#0E1525] border border-slate-200 dark:border-[#1E293B] space-y-2"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <FileTypeIcon entry={entry} />
                          <input
                            type="checkbox"
                            checked={selectedLocalPaths.includes(entry.relativePath)}
                            onChange={() =>
                              setSelectedLocalPaths((prev) =>
                                prev.includes(entry.relativePath)
                                  ? prev.filter((p) => p !== entry.relativePath)
                                  : [...prev, entry.relativePath]
                              )
                            }
                            className="w-3.5 h-3.5 accent-blue-600 rounded"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            entry.isDirectory
                              ? onRefreshFiles(entry.relativePath)
                              : onPreviewFile(entry.relativePath)
                          }
                          className="block w-full text-left text-xs font-medium text-slate-900 dark:text-white truncate hover:underline"
                        >
                          {entry.name}
                        </button>
                        <div className="flex items-center justify-between text-[11px] text-slate-500">
                          <span className="font-mono tabular-nums">
                            {entry.isDirectory ? '—' : formatBytes(entry.sizeBytes)}
                          </span>
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setRenameTarget({
                                  scope: 'local',
                                  relativePath: entry.relativePath,
                                  currentName: entry.name,
                                });
                                setRenameDraft(entry.name);
                              }}
                              className="text-slate-400 hover:text-blue-600 dark:hover:text-[#60A5FA]"
                              aria-label={`Rename ${entry.name}`}
                            >
                              <Pencil className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteFile(entry.relativePath)}
                              className="text-slate-400 hover:text-red-500"
                              aria-label={`Delete ${entry.name}`}
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-[#22304A] text-xs font-medium text-slate-500 dark:text-slate-400 bg-slate-50/60 dark:bg-[#0E1525]/60">
                        <th className="py-2.5 pl-4 pr-2 w-8">
                          <input
                            type="checkbox"
                            aria-label="Select all desktop items"
                            checked={
                              processedLocalFiles.length > 0 &&
                              selectedLocalPaths.length === processedLocalFiles.length
                            }
                            onChange={(e) =>
                              setSelectedLocalPaths(
                                e.target.checked ? processedLocalFiles.map((f) => f.relativePath) : []
                              )
                            }
                            className="w-3.5 h-3.5 accent-blue-600 rounded"
                          />
                        </th>
                        <th className="py-2.5 px-2">
                          <button
                            type="button"
                            onClick={() =>
                              setLocalSort((s) => ({
                                field: 'name',
                                asc: s.field === 'name' ? !s.asc : true,
                              }))
                            }
                            className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white"
                          >
                            Name
                            {localSort.field === 'name' &&
                              (localSort.asc ? (
                                <ArrowUp className="w-3 h-3" />
                              ) : (
                                <ArrowDown className="w-3 h-3" />
                              ))}
                          </button>
                        </th>
                        <th className="py-2.5 px-2">
                          <button
                            type="button"
                            onClick={() =>
                              setLocalSort((s) => ({
                                field: 'size',
                                asc: s.field === 'size' ? !s.asc : true,
                              }))
                            }
                            className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white"
                          >
                            Size
                            {localSort.field === 'size' &&
                              (localSort.asc ? (
                                <ArrowUp className="w-3 h-3" />
                              ) : (
                                <ArrowDown className="w-3 h-3" />
                              ))}
                          </button>
                        </th>
                        <th className="py-2.5 px-2">
                          <button
                            type="button"
                            onClick={() =>
                              setLocalSort((s) => ({
                                field: 'modified',
                                asc: s.field === 'modified' ? !s.asc : true,
                              }))
                            }
                            className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white"
                          >
                            Modified
                            {localSort.field === 'modified' &&
                              (localSort.asc ? (
                                <ArrowUp className="w-3 h-3" />
                              ) : (
                                <ArrowDown className="w-3 h-3" />
                              ))}
                          </button>
                        </th>
                        <th className="py-2.5 pr-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-[#1E293B] text-xs">
                      {processedLocalFiles.map((entry) => (
                        <tr
                          key={entry.relativePath}
                          className="group hover:bg-slate-50 dark:hover:bg-[#19243C]/60"
                        >
                          <td className="py-2.5 pl-4 pr-2">
                            <input
                              type="checkbox"
                              aria-label={`Select ${entry.name}`}
                              checked={selectedLocalPaths.includes(entry.relativePath)}
                              onChange={() =>
                                setSelectedLocalPaths((prev) =>
                                  prev.includes(entry.relativePath)
                                    ? prev.filter((p) => p !== entry.relativePath)
                                    : [...prev, entry.relativePath]
                                )
                              }
                              className="w-3.5 h-3.5 accent-blue-600 rounded"
                            />
                          </td>
                          <td className="py-2.5 px-2 max-w-[160px]">
                            <button
                              type="button"
                              onClick={() =>
                                entry.isDirectory
                                  ? onRefreshFiles(entry.relativePath)
                                  : onPreviewFile(entry.relativePath)
                              }
                              className="inline-flex items-center gap-2.5 font-medium text-slate-900 dark:text-slate-100 hover:text-blue-600 dark:hover:text-[#60A5FA] min-w-0 max-w-full"
                            >
                              <FileTypeIcon entry={entry} />
                              <span className="truncate">{entry.name}</span>
                            </button>
                          </td>
                          <td className="py-2.5 px-2 font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
                            {entry.isDirectory ? '—' : formatBytes(entry.sizeBytes)}
                          </td>
                          <td className="py-2.5 px-2 tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
                            {formatRelativeFileTime(entry.lastModifiedMs)}
                          </td>
                          <td className="py-2.5 pr-3 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              {!entry.isDirectory && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => onPreviewFile(entry.relativePath)}
                                    className="p-1 rounded text-slate-400 hover:text-blue-600 dark:hover:text-[#60A5FA]"
                                    aria-label={`Preview ${entry.name}`}
                                  >
                                    <Eye className="w-3.5 h-3.5" />
                                  </button>
                                  {isRemoteConnected && (
                                    <button
                                      type="button"
                                      onClick={() => onPushLocalFileToRemote(entry.relativePath)}
                                      className="p-1 rounded text-slate-400 hover:text-[#38BDF8]"
                                      aria-label={`Send ${entry.name} to phone`}
                                    >
                                      <Send className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                  <a
                                    href={`/api/files/download?path=${encodeURIComponent(entry.relativePath)}`}
                                    download={entry.name}
                                    className="p-1 rounded text-slate-400 hover:text-emerald-500"
                                    aria-label={`Download ${entry.name}`}
                                  >
                                    <Download className="w-3.5 h-3.5" />
                                  </a>
                                </>
                              )}
                              <button
                                type="button"
                                onClick={() => {
                                  setRenameTarget({
                                    scope: 'local',
                                    relativePath: entry.relativePath,
                                    currentName: entry.name,
                                  });
                                  setRenameDraft(entry.name);
                                }}
                                className="p-1 rounded text-slate-400 hover:text-blue-600 dark:hover:text-[#60A5FA]"
                                aria-label={`Rename ${entry.name}`}
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onDeleteFile(entry.relativePath)}
                                className="p-1 rounded text-slate-400 hover:text-red-500"
                                aria-label={`Delete ${entry.name}`}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>

              {/* Pane Footer Summary & Batch Actions */}
              <div className="wl-pane-footer">
                <span>
                  {processedLocalFiles.length} items · {formatBytes(localTotalBytes)}
                </span>
                {selectedLocalPaths.length > 0 && (
                  <div className="flex items-center gap-2 font-sans">
                    <span className="text-blue-600 dark:text-[#60A5FA] font-medium">
                      {selectedLocalPaths.length} selected
                    </span>
                    <button
                      type="button"
                      onClick={async () => {
                        await onBatchDeleteFiles(selectedLocalPaths);
                        setSelectedLocalPaths([]);
                      }}
                      className="px-2 py-0.5 rounded bg-red-600/15 text-red-600 dark:text-red-400 hover:bg-red-600/25 font-medium whitespace-nowrap"
                    >
                      Delete Selected
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedLocalPaths([])}
                      className="text-slate-400 hover:text-slate-700 dark:hover:text-white"
                    >
                      Clear
                    </button>
                  </div>
                )}
              </div>
            </section>

            {/* CENTER BIDIRECTIONAL SYNC / TRANSFER CONTROL */}
            <div className="flex xl:flex-col items-center justify-center py-2 px-1 gap-2">
              <div className="hidden xl:block w-px flex-1 bg-slate-200 dark:bg-[#1A2D4C]" />
              <button
                type="button"
                onClick={handleBidirectionalTransfer}
                title="Transfer selected files between Desktop & Remote Device"
                aria-label="Transfer Files"
                className="w-11 h-11 rounded-full wl-btn-primary flex items-center justify-center shadow-lg shrink-0"
              >
                <ArrowLeftRight className="w-4 h-4" />
              </button>
              <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300 text-center leading-tight whitespace-nowrap">
                Transfer<span className="hidden xl:inline"><br /></span><span className="xl:hidden"> </span>Files
              </span>
              <div className="hidden xl:block w-px flex-1 bg-slate-200 dark:bg-[#1A2D4C]" />
            </div>

            {/* RIGHT PANE: Remote Device Internal Storage */}
            <section
              className={`wl-pane h-full min-h-0 ${
                fileSource === 'remote' ? 'border-slate-300 dark:border-[#2B3D5E]' : ''
              }`}
            >
              {/* Pane Header */}
              <div className="wl-pane-header">
                <div className="flex items-center gap-3 min-w-0">
                  <Smartphone className="w-5 h-5 text-slate-500 dark:text-slate-300 shrink-0" />
                  <div className="min-w-0">
                    <h2 className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                      {remoteFileMeta?.rootLabel || 'Remote Device Internal Storage'}
                    </h2>
                    <p className="text-xs font-mono text-slate-500 dark:text-slate-400 truncate">
                      {isRemoteConnected && remoteState.status === 'CONNECTED'
                        ? `${remoteFileMeta?.isInternalStorage === false ? '~' : '/storage/emulated/0'}${remotePath ? `/${remotePath}` : ''}`
                        : '/storage/emulated/0'}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {isRemoteConnected &&
                    remoteState.status === 'CONNECTED' &&
                    remoteState.metrics.peerPlatform === 'DESKTOP' && (
                      <button
                        type="button"
                        onClick={() => setShowRemoteFolderComposer((v) => !v)}
                        className="p-2 rounded-lg wl-btn-icon"
                        aria-label="New folder on remote device"
                        title="New folder on remote device"
                      >
                        <FolderPlus className="w-4 h-4" />
                      </button>
                    )}
                  <button
                    type="button"
                    onClick={() => {
                      if (isRemoteConnected) onRefreshRemoteFiles(remotePath);
                      else onAutoConnectLan?.({ slotIndex: activeRemoteSlot });
                    }}
                    className="p-2 rounded-lg wl-btn-icon"
                    aria-label="Refresh remote device storage"
                  >
                    <RefreshCw className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowNoteModal(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg wl-btn-contrast whitespace-nowrap shrink-0"
                  >
                    <FilePlus2 className="w-3.5 h-3.5" />
                    Save Note
                  </button>
                </div>
              </div>

              {showRemoteFolderComposer && isRemoteConnected && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!remoteFolderDraft.trim()) return;
                    onCreateRemoteFolder(remoteFolderDraft.trim());
                    setRemoteFolderDraft('');
                    setShowRemoteFolderComposer(false);
                  }}
                  className="wl-pane-toolbar bg-slate-50 dark:bg-[#0E1525]"
                >
                  <input
                    type="text"
                    autoFocus
                    value={remoteFolderDraft}
                    onChange={(e) => setRemoteFolderDraft(e.target.value)}
                    placeholder="Remote folder name..."
                    className="flex-1 px-2.5 py-1 text-xs rounded-lg border border-slate-200 dark:border-[#22304A] bg-white dark:bg-[#0B1120] text-slate-900 dark:text-white"
                  />
                  <button
                    type="submit"
                    className="px-3 py-1 text-xs font-semibold rounded-lg wl-btn-primary whitespace-nowrap shrink-0"
                  >
                    Create
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowRemoteFolderComposer(false)}
                    className="px-2.5 py-1 text-xs rounded-lg wl-btn-secondary"
                  >
                    Cancel
                  </button>
                </form>
              )}

              {/* Search, Filter & View Controls */}
              <div className="wl-pane-toolbar">
                <div className="relative flex-1 min-w-0">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={remoteSearch}
                    onChange={(e) => setRemoteSearch(e.target.value)}
                    placeholder="Search files..."
                    className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-[#22304A] bg-slate-50 dark:bg-[#0B1120] text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#2B7FFF]"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const order: ('all' | 'folders' | 'documents' | 'media')[] = [
                      'all',
                      'folders',
                      'documents',
                      'media',
                    ];
                    setRemoteFilter(order[(order.indexOf(remoteFilter) + 1) % order.length]);
                  }}
                  title={`Filter: ${remoteFilter}`}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs rounded-lg whitespace-nowrap shrink-0 ${
                    remoteFilter !== 'all'
                      ? 'border border-[#2B7FFF] bg-blue-50 dark:bg-[#1B2A4A] text-blue-600 dark:text-[#60A5FA]'
                      : 'wl-btn-icon'
                  }`}
                >
                  <Filter className="w-3.5 h-3.5" />
                  {remoteFilter !== 'all' && <span className="capitalize">{remoteFilter}</span>}
                </button>
                <div className="inline-flex items-center p-0.5 rounded-lg border border-slate-200 dark:border-[#1D3254] bg-slate-100 dark:bg-[#081224] shrink-0">
                  <button
                    type="button"
                    onClick={() => setRemoteViewMode('grid')}
                    aria-label="Remote grid view"
                    className={`p-1.5 rounded-md transition-colors ${
                      remoteViewMode === 'grid'
                        ? 'bg-[#2B82FF] text-white'
                        : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <LayoutGrid className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setRemoteViewMode('list')}
                    aria-label="Remote list view"
                    className={`p-1.5 rounded-md transition-colors ${
                      remoteViewMode === 'list'
                        ? 'bg-[#2B82FF] text-white'
                        : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <List className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {isRemoteConnected && remoteFileMeta?.error && (
                <div className="px-4 py-2 bg-amber-50/80 dark:bg-amber-950/30 border-b border-amber-200 dark:border-amber-800/50 flex items-center gap-2 text-xs text-amber-800 dark:text-amber-300">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{remoteFileMeta.error}</span>
                </div>
              )}

              {/* Remote File Table / Empty Standby State */}
              <div className="flex-1 min-h-0 overflow-y-auto overflow-x-auto">
                {!isRemoteConnected ? (
                  <div className="flex flex-col h-full">
                    <div className="border-b border-slate-200 dark:border-[#22304A] bg-slate-50/60 dark:bg-[#0E1525]/60 px-4 py-2.5 grid grid-cols-12 text-xs font-medium text-slate-500 dark:text-slate-400">
                      <span className="col-span-6">Name</span>
                      <span className="col-span-2">Size</span>
                      <span className="col-span-4">Modified</span>
                    </div>
                    <div className="flex-1 py-8 px-6 flex flex-col items-center justify-center text-center space-y-3">
                      <div className="w-11 h-11 rounded-xl bg-blue-50 dark:bg-[#1B2A4A] text-blue-600 dark:text-[#38BDF8] flex items-center justify-center">
                        <Smartphone className="w-5 h-5" />
                      </div>
                      <div className="space-y-1 max-w-xs">
                        <p className="text-sm font-semibold text-slate-900 dark:text-white">
                          No remote device connected
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          Auto-connect a WiFiLink Android APK or LAN peer on the same Wi-Fi to browse /storage/emulated/0.
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onAutoConnectLan?.({ slotIndex: activeRemoteSlot })}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-lg wl-btn-primary whitespace-nowrap shrink-0"
                        >
                          <Wifi className="w-3.5 h-3.5" />
                          Auto-Connect LAN
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowQrModal(true)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-lg wl-btn-secondary whitespace-nowrap shrink-0"
                        >
                          <QrCode className="w-3.5 h-3.5" />
                          Pair QR
                        </button>
                      </div>
                    </div>
                  </div>
                ) : processedRemoteFiles.length === 0 ? (
                  <div className="py-16 px-6 text-center space-y-2">
                    <p className="text-sm font-medium text-slate-900 dark:text-white">
                      {remoteFiles.length === 0
                        ? 'Remote folder empty or awaiting device response'
                        : 'No matching remote files'}
                    </p>
                    <button
                      type="button"
                      onClick={() => onRefreshRemoteFiles(remotePath)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg wl-btn-secondary"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      Refresh Remote Directory
                    </button>
                  </div>
                ) : remoteViewMode === 'grid' ? (
                  <div className="p-3 grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                    {processedRemoteFiles.map((entry) => (
                      <div
                        key={entry.relativePath}
                        className="p-3 rounded-xl bg-slate-50 dark:bg-[#0E1525] border border-slate-200 dark:border-[#1E293B] space-y-2"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <FileTypeIcon entry={entry} />
                          <input
                            type="checkbox"
                            checked={selectedRemotePaths.includes(entry.relativePath)}
                            onChange={() =>
                              setSelectedRemotePaths((prev) =>
                                prev.includes(entry.relativePath)
                                  ? prev.filter((p) => p !== entry.relativePath)
                                  : [...prev, entry.relativePath]
                              )
                            }
                            className="w-3.5 h-3.5 accent-blue-600 rounded"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            entry.isDirectory
                              ? onRefreshRemoteFiles(entry.relativePath)
                              : onPreviewRemoteFile(entry.relativePath)
                          }
                          className="block w-full text-left text-xs font-medium text-slate-900 dark:text-white truncate hover:underline"
                        >
                          {entry.name}
                        </button>
                        <div className="flex items-center justify-between text-[11px] text-slate-500">
                          <span className="font-mono tabular-nums">
                            {entry.isDirectory ? '—' : formatBytes(entry.sizeBytes)}
                          </span>
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setRenameTarget({
                                  scope: 'remote',
                                  relativePath: entry.relativePath,
                                  currentName: entry.name,
                                });
                                setRenameDraft(entry.name);
                              }}
                              className="text-slate-400 hover:text-blue-600 dark:hover:text-[#60A5FA]"
                              aria-label={`Rename ${entry.name}`}
                            >
                              <Pencil className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteRemoteFile(entry.relativePath)}
                              className="text-slate-400 hover:text-red-500"
                              aria-label={`Delete ${entry.name}`}
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-[#22304A] text-xs font-medium text-slate-500 dark:text-slate-400 bg-slate-50/60 dark:bg-[#0E1525]/60">
                        <th className="py-2.5 pl-4 pr-2 w-8">
                          <input
                            type="checkbox"
                            aria-label="Select all remote items"
                            checked={
                              processedRemoteFiles.length > 0 &&
                              selectedRemotePaths.length === processedRemoteFiles.length
                            }
                            onChange={(e) =>
                              setSelectedRemotePaths(
                                e.target.checked ? processedRemoteFiles.map((f) => f.relativePath) : []
                              )
                            }
                            className="w-3.5 h-3.5 accent-blue-600 rounded"
                          />
                        </th>
                        <th className="py-2.5 px-2">
                          <button
                            type="button"
                            onClick={() =>
                              setRemoteSort((s) => ({
                                field: 'name',
                                asc: s.field === 'name' ? !s.asc : true,
                              }))
                            }
                            className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white"
                          >
                            Name
                            {remoteSort.field === 'name' &&
                              (remoteSort.asc ? (
                                <ArrowUp className="w-3 h-3" />
                              ) : (
                                <ArrowDown className="w-3 h-3" />
                              ))}
                          </button>
                        </th>
                        <th className="py-2.5 px-2">
                          <button
                            type="button"
                            onClick={() =>
                              setRemoteSort((s) => ({
                                field: 'size',
                                asc: s.field === 'size' ? !s.asc : true,
                              }))
                            }
                            className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white"
                          >
                            Size
                            {remoteSort.field === 'size' &&
                              (remoteSort.asc ? (
                                <ArrowUp className="w-3 h-3" />
                              ) : (
                                <ArrowDown className="w-3 h-3" />
                              ))}
                          </button>
                        </th>
                        <th className="py-2.5 px-2">
                          <button
                            type="button"
                            onClick={() =>
                              setRemoteSort((s) => ({
                                field: 'modified',
                                asc: s.field === 'modified' ? !s.asc : true,
                              }))
                            }
                            className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white"
                          >
                            Modified
                            {remoteSort.field === 'modified' &&
                              (remoteSort.asc ? (
                                <ArrowUp className="w-3 h-3" />
                              ) : (
                                <ArrowDown className="w-3 h-3" />
                              ))}
                          </button>
                        </th>
                        <th className="py-2.5 pr-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-[#1E293B] text-xs">
                      {processedRemoteFiles.map((entry) => (
                        <tr
                          key={entry.relativePath}
                          className="hover:bg-slate-50 dark:hover:bg-[#19243C]/60"
                        >
                          <td className="py-2.5 pl-4 pr-2">
                            <input
                              type="checkbox"
                              aria-label={`Select ${entry.name}`}
                              checked={selectedRemotePaths.includes(entry.relativePath)}
                              onChange={() =>
                                setSelectedRemotePaths((prev) =>
                                  prev.includes(entry.relativePath)
                                    ? prev.filter((p) => p !== entry.relativePath)
                                    : [...prev, entry.relativePath]
                                )
                              }
                              className="w-3.5 h-3.5 accent-blue-600 rounded"
                            />
                          </td>
                          <td className="py-2.5 px-2 max-w-[160px]">
                            <button
                              type="button"
                              onClick={() =>
                                entry.isDirectory
                                  ? onRefreshRemoteFiles(entry.relativePath)
                                  : onPreviewRemoteFile(entry.relativePath)
                              }
                              className="inline-flex items-center gap-2.5 font-medium text-slate-900 dark:text-slate-100 hover:text-blue-600 dark:hover:text-[#60A5FA] min-w-0 max-w-full"
                            >
                              <FileTypeIcon entry={entry} />
                              <span className="truncate">{entry.name}</span>
                            </button>
                          </td>
                          <td className="py-2.5 px-2 font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
                            {entry.isDirectory ? '—' : formatBytes(entry.sizeBytes)}
                          </td>
                          <td className="py-2.5 px-2 tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
                            {formatRelativeFileTime(entry.lastModifiedMs)}
                          </td>
                          <td className="py-2.5 pr-3 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              {!entry.isDirectory && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => onPreviewRemoteFile(entry.relativePath)}
                                    className="p-1 rounded text-slate-400 hover:text-blue-600 dark:hover:text-[#60A5FA]"
                                    aria-label={`Preview ${entry.name}`}
                                  >
                                    <Eye className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => onDownloadRemoteFile(entry.relativePath)}
                                    className="p-1 rounded text-slate-400 hover:text-emerald-500"
                                    aria-label={`Pull ${entry.name} to desktop`}
                                  >
                                    <Download className="w-3.5 h-3.5" />
                                  </button>
                                </>
                              )}
                              <button
                                type="button"
                                onClick={() => {
                                  setRenameTarget({
                                    scope: 'remote',
                                    relativePath: entry.relativePath,
                                    currentName: entry.name,
                                  });
                                  setRenameDraft(entry.name);
                                }}
                                className="p-1 rounded text-slate-400 hover:text-blue-600 dark:hover:text-[#60A5FA]"
                                aria-label={`Rename ${entry.name}`}
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onDeleteRemoteFile(entry.relativePath)}
                                className="p-1 rounded text-slate-400 hover:text-red-500"
                                aria-label={`Delete ${entry.name}`}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>

              {/* Pane Footer Summary */}
              <div className="wl-pane-footer">
                <span>
                  {processedRemoteFiles.length} items · {formatBytes(remoteTotalBytes)}
                </span>
                {remotePath && isRemoteConnected && (
                  <button
                    type="button"
                    onClick={() => {
                      const parent = remotePath.includes('/')
                        ? remotePath.slice(0, remotePath.lastIndexOf('/'))
                        : '';
                      onRefreshRemoteFiles(parent);
                    }}
                    className="text-blue-600 dark:text-[#60A5FA] hover:underline font-sans font-medium"
                  >
                    Up One Level
                  </button>
                )}
              </div>
            </section>
          </div>

          <PageStatusBanner
            headline="Ready to manage your files"
            description="Select files and use the transfer button to move them between devices."
            isConnected={isRemoteConnected}
            isLanReady={hostDiscoverable}
          />
        </div>
      )}

      {/* Sub-Tab 3: Real-Time Audio & WAV Recorder Studio (File Manager Style) */}
      {subTab === 'audio' && (() => {
        const qAudio = audioSearch.trim().toLowerCase();
        const filteredRecordings = qAudio
          ? recordings.filter((r) => r.name.toLowerCase().includes(qAudio))
          : recordings;

        return (
          <div className="flex-1 min-h-0 flex flex-col gap-3 overflow-hidden">
            <PageHeaderBanner
              icon={Mic}
              title="Audio & Recorder"
              subtitle="Stream real-time device audio & microphone PCM or capture audio clips locally"
              connectedPeerName={
                isRemoteConnected && remoteState.status === 'CONNECTED'
                  ? remoteState.metrics.peerName
                  : null
              }
              connectedPeerPlatform={
                isRemoteConnected && remoteState.status === 'CONNECTED'
                  ? remoteState.metrics.peerPlatform
                  : null
              }
              hostDiscoverable={hostDiscoverable}
              onDeviceCardClick={() =>
                isRemoteConnected
                  ? onOpenViewer(false)
                  : onAutoConnectLan?.({ slotIndex: activeRemoteSlot })
              }
            />

            {/* Top Action Toolbar */}
            <div className="shrink-0 flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-2">
                {onStartMicStream && onStopMicStream && (
                  <>
                    <button
                      type="button"
                      onClick={() => (micStream?.active ? onStopMicStream() : onStartMicStream(0))}
                      className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-xl whitespace-nowrap shrink-0 ${
                        micStream?.active
                          ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                          : 'wl-btn-primary'
                      }`}
                    >
                      {micStream?.active ? (
                        <MicOff className="w-3.5 h-3.5" />
                      ) : (
                        <Mic className="w-3.5 h-3.5" />
                      )}
                      {micStream?.active ? 'Stop Live Mic' : 'Send Live Mic'}
                    </button>

                    {micStream?.active && onToggleMicMuted && (
                      <button
                        type="button"
                        onClick={onToggleMicMuted}
                        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl wl-btn-secondary whitespace-nowrap shrink-0"
                      >
                        {micStream.muted ? (
                          <MicOff className="w-3.5 h-3.5 text-amber-500" />
                        ) : (
                          <Mic className="w-3.5 h-3.5 text-emerald-500" />
                        )}
                        {micStream.muted ? 'Mic Muted' : 'Mute Mic'}
                      </button>
                    )}
                  </>
                )}

                {isRecording ? (
                  <button
                    type="button"
                    onClick={stopDesktopRecording}
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-xl bg-red-600 text-white hover:bg-red-700 whitespace-nowrap shrink-0"
                  >
                    <Square className="w-3.5 h-3.5" />
                    Stop Recording ({Math.floor(recordSeconds / 60)}:{String(recordSeconds % 60).padStart(2, '0')})
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={startDesktopRecording}
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-xl wl-btn-secondary whitespace-nowrap shrink-0"
                  >
                    <Mic className="w-3.5 h-3.5" />
                    Record Audio Clip
                  </button>
                )}

                <button
                  type="button"
                  disabled={!isRemoteConnected && !hostActiveClient}
                  onClick={() => onToggleRemoteAudio(!audioState.enabled, audioState.source)}
                  className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-xl disabled:opacity-40 whitespace-nowrap shrink-0 ${
                    audioState.enabled ? 'bg-red-600 text-white hover:bg-red-700' : 'wl-btn-secondary'
                  }`}
                >
                  <Headphones className="w-3.5 h-3.5" />
                  {audioState.enabled ? 'Stop Remote Audio' : 'Listen to Remote Audio'}
                </button>

                <button
                  type="button"
                  onClick={() => onSetAudioMuted(!audioState.muted)}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-xl wl-btn-secondary whitespace-nowrap shrink-0"
                >
                  {audioState.muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                  {audioState.muted ? 'Output Muted' : 'Mute Output'}
                </button>
              </div>

              <div className="flex items-center gap-2 text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                <span>~/.wifilink/recordings · {audioState.sampleRateHz} Hz</span>
                <button
                  type="button"
                  onClick={onRefreshRecordings}
                  className="p-2 rounded-lg wl-btn-icon"
                  aria-label="Refresh recordings"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-3 items-stretch overflow-hidden">
              {/* Left Pane: Live Microphone & Remote Audio Stream */}
              <section className="lg:col-span-5 wl-pane h-full min-h-0">
                <div className="wl-pane-header">
                  <div className="flex items-center gap-3 min-w-0">
                    <Headphones className="w-5 h-5 text-blue-600 dark:text-[#38BDF8] shrink-0" />
                    <div className="min-w-0">
                      <h2 className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                        Live Audio &amp; Microphone Bridge
                      </h2>
                      <p className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                        PCM {audioState.sampleRateHz} Hz · {isRemoteConnected || hostActiveClient ? 'Link Active' : 'Standby'}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={!isRemoteConnected && !hostActiveClient}
                    onClick={() => onToggleRemoteAudio(!audioState.enabled, audioState.source)}
                    className="px-3 py-1.5 text-xs rounded-lg wl-btn-contrast disabled:opacity-40 shrink-0"
                  >
                    {audioState.enabled ? 'Stop Listen' : 'Listen'}
                  </button>
                </div>

                <div className="p-4 space-y-3.5 flex-1 min-h-0 overflow-y-auto">
                  {/* Live Desktop Microphone Stream Card */}
                  <div className="p-3 rounded-xl border border-slate-200 dark:border-[#1E3256] bg-slate-50/70 dark:bg-[#081224] space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                          Desktop Microphone Stream (getUserMedia)
                        </p>
                        <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                          {micStream?.active
                            ? micStream.muted
                              ? 'Muted (paused frames)'
                              : `Streaming ${micStream.sampleRateHz} Hz Mono PCM`
                            : 'Idle · Ready to capture'}
                        </p>
                      </div>
                      {onStartMicStream && onStopMicStream && (
                        <button
                          type="button"
                          onClick={() => (micStream?.active ? onStopMicStream() : onStartMicStream(0))}
                          className={`px-2.5 py-1 text-xs font-semibold rounded-lg shrink-0 ${
                            micStream?.active
                              ? 'bg-red-600 text-white hover:bg-red-700'
                              : 'wl-btn-primary'
                          }`}
                        >
                          {micStream?.active ? 'Stop Mic' : 'Start Mic'}
                        </button>
                      )}
                    </div>

                    <div className="h-2 w-full rounded-full bg-slate-200 dark:bg-[#13223D] overflow-hidden">
                      <div
                        className="h-full bg-emerald-500 transition-all duration-75"
                        style={{ width: `${Math.round((micStream?.level || 0) * 100)}%` }}
                      />
                    </div>

                    {onStartMicStream && (
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <button
                          type="button"
                          onClick={() => onStartMicStream(3)}
                          className="text-blue-600 dark:text-[#60A5FA] hover:underline font-medium"
                        >
                          Test Loopback Monitor
                        </button>
                        {micStream?.active && onToggleMicMuted && (
                          <button
                            type="button"
                            onClick={onToggleMicMuted}
                            className="text-slate-600 dark:text-slate-300 hover:underline font-medium"
                          >
                            {micStream.muted ? 'Unmute Mic' : 'Mute Mic'}
                          </button>
                        )}
                      </div>
                    )}

                    {micStream?.error && (
                      <p className="text-[11px] text-amber-600 dark:text-amber-400 bg-amber-500/10 border border-amber-500/25 rounded-lg px-2.5 py-1.5">
                        {micStream.error}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center justify-between text-xs pb-2 border-b border-slate-100 dark:border-[#1E293B]">
                    <span className="text-slate-500 dark:text-slate-400">Remote Receive Status</span>
                    <span
                      className={
                        audioState.enabled
                          ? 'font-semibold text-emerald-600 dark:text-emerald-400'
                          : 'text-slate-600 dark:text-slate-300'
                      }
                    >
                      {isRemoteConnected || hostActiveClient
                        ? audioState.enabled
                          ? `Receiving (${audioState.source === 'MICROPHONE' ? 'Mic' : 'Device Audio'})`
                          : 'Standby'
                        : 'Connect a peer to receive remote audio'}
                    </span>
                  </div>

                  <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-[#13223D] overflow-hidden">
                    <div
                      className="h-full bg-[#38BDF8] transition-all duration-75"
                      style={{ width: `${Math.round((audioState.liveLevel || 0) * 100)}%` }}
                    />
                  </div>

                  {audioState.error && (
                    <p className="text-[11px] text-amber-600 dark:text-amber-400 bg-amber-500/10 border border-amber-500/25 rounded-lg px-2.5 py-1.5">
                      {audioState.error}
                    </p>
                  )}

                  <div className="space-y-1.5">
                    <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      Remote Capture Source
                    </span>
                    <div className="grid grid-cols-2 gap-2">
                      {(['DEVICE_PLAYBACK', 'MICROPHONE'] as AudioSourceMode[]).map((src) => (
                        <button
                          key={src}
                          type="button"
                          disabled={!isRemoteConnected && !hostActiveClient}
                          onClick={() => onToggleRemoteAudio(audioState.enabled, src)}
                          className={`px-3 py-2 text-xs font-semibold rounded-xl transition-colors disabled:opacity-40 whitespace-nowrap shrink-0 ${
                            audioState.source === src ? 'wl-btn-primary' : 'wl-btn-secondary'
                          }`}
                        >
                          {src === 'DEVICE_PLAYBACK' ? 'Device Playback' : 'Remote Mic'}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1.5 pt-2 border-t border-slate-100 dark:border-[#1E293B]">
                    <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      Remote Hardware Volume Keys
                    </span>
                    <div className="grid grid-cols-3 gap-2">
                      {(
                        [
                          ['VOLUME_DOWN', 'Vol -'],
                          ['VOLUME_MUTE', 'Mute'],
                          ['VOLUME_UP', 'Vol +'],
                        ] as const
                      ).map(([action, label]) => (
                        <button
                          key={action}
                          type="button"
                          onClick={() => onSendSystemAction(action)}
                          className="py-2 text-xs font-semibold rounded-xl wl-btn-secondary whitespace-nowrap shrink-0"
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="wl-pane-footer">
                  <span>{audioState.muted ? 'Output Muted' : 'Output Active'}</span>
                  <span>{audioState.sampleRateHz} Hz · WireProtocol Audio</span>
                </div>
              </section>

              {/* Right Pane: Desktop Audio Recorder & Archive */}
              <section className="lg:col-span-7 wl-pane h-full min-h-0">
                <div className="wl-pane-header">
                  <div className="flex items-center gap-3 min-w-0">
                    <Mic className="w-5 h-5 text-blue-600 dark:text-[#38BDF8] shrink-0" />
                    <div className="min-w-0">
                      <h2 className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                        Desktop Audio Archive
                      </h2>
                      <p className="text-xs font-mono text-slate-500 dark:text-slate-400 truncate">
                        ~/.wifilink/recordings
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={onRefreshRecordings}
                      className="p-2 rounded-lg wl-btn-icon"
                      aria-label="Refresh recordings"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                    </button>
                    {isRecording ? (
                      <button
                        type="button"
                        onClick={stopDesktopRecording}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-red-600 text-white hover:bg-red-700 whitespace-nowrap shrink-0"
                      >
                        <Square className="w-3.5 h-3.5" />
                        Stop
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={startDesktopRecording}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-lg wl-btn-contrast whitespace-nowrap shrink-0"
                      >
                        <Mic className="w-3.5 h-3.5" />
                        New Clip
                      </button>
                    )}
                  </div>
                </div>

                <div className="wl-pane-toolbar">
                  <div className="relative flex-1 min-w-0">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={audioSearch}
                      onChange={(e) => setAudioSearch(e.target.value)}
                      placeholder="Search saved audio clips..."
                      className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-[#22304A] bg-slate-50 dark:bg-[#0B1120] text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#2B7FFF]"
                    />
                  </div>
                </div>

                <div className="flex-1 min-h-0 overflow-y-auto">
                  {isRecording && (
                    <div className="p-3.5 border-b border-slate-200/70 dark:border-[#1E293B] space-y-1.5">
                      <div className="flex justify-between text-xs font-mono text-slate-500">
                        <span>Capturing Live Microphone Input</span>
                        <span className="tabular-nums">{Math.round(micLevel * 100)}%</span>
                      </div>
                      <div className="h-2 rounded-full bg-slate-100 dark:bg-[#0B1120] overflow-hidden">
                        <div
                          className="h-full bg-[#2B7FFF] transition-all duration-75"
                          style={{ width: `${Math.round(micLevel * 100)}%` }}
                        />
                      </div>
                    </div>
                  )}

                  {recordError && (
                    <p className="px-4 py-2 text-xs text-red-600 dark:text-red-400">{recordError}</p>
                  )}

                  {filteredRecordings.length === 0 ? (
                    <p className="py-14 px-6 text-center text-xs text-slate-500">
                      {recordings.length === 0
                        ? 'No audio recordings saved yet. Click Record Audio Clip to save a recording.'
                        : 'No matching recordings found.'}
                    </p>
                  ) : (
                    <div className="divide-y divide-slate-100 dark:divide-[#1E293B]">
                      {filteredRecordings.map((rec) => (
                        <div key={rec.name} className="px-4 py-3 space-y-2 hover:bg-slate-50 dark:hover:bg-[#19243C]/60">
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="font-mono font-medium text-slate-900 dark:text-white truncate">
                              {rec.name}
                            </span>
                            <div className="flex items-center gap-2.5 shrink-0">
                              <span className="font-mono text-slate-400 tabular-nums">
                                {formatBytes(rec.sizeBytes)}
                              </span>
                              <a
                                href={`/api/audio/recordings/${encodeURIComponent(rec.name)}`}
                                download={rec.name}
                                className="p-1 rounded text-slate-400 hover:text-emerald-500"
                                aria-label={`Download ${rec.name}`}
                              >
                                <Download className="w-3.5 h-3.5" />
                              </a>
                              <button
                                type="button"
                                onClick={() => onDeleteRecording(rec.name)}
                                className="p-1 rounded text-slate-400 hover:text-red-500"
                                aria-label={`Delete ${rec.name}`}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                          <audio
                            controls
                            preload="metadata"
                            src={`/api/audio/recordings/${encodeURIComponent(rec.name)}`}
                            className="w-full h-8"
                          />
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="wl-pane-footer">
                  <span>{filteredRecordings.length} clip(s)</span>
                  <span>WAV / WebM Archive</span>
                </div>
              </section>
            </div>

            <PageStatusBanner
              headline="Ready to capture or stream remote audio."
              description="Audio clips save locally to ~/.wifilink/recordings and stream at 48 kHz."
              isConnected={isRemoteConnected}
              isLanReady={hostDiscoverable}
            />
          </div>
        );
      })()}

      {/* Sub-Tab 4: Apps, Screen Time & Device Settings (File Manager Style) */}
      {subTab === 'controls' && (
        <div className="flex-1 min-h-0 flex flex-col gap-3 overflow-hidden">
          <PageHeaderBanner
            icon={LayoutGrid}
            title="Apps, Screen Time & Settings"
            subtitle="Launch Android apps, enforce downtime blocklists, and manage auto-connect preferences"
            connectedPeerName={
              isRemoteConnected && remoteState.status === 'CONNECTED'
                ? remoteState.metrics.peerName
                : null
            }
            connectedPeerPlatform={
              isRemoteConnected && remoteState.status === 'CONNECTED'
                ? remoteState.metrics.peerPlatform
                : null
            }
            hostDiscoverable={hostDiscoverable}
            onDeviceCardClick={() =>
              isRemoteConnected
                ? onOpenViewer(false)
                : onAutoConnectLan?.({ slotIndex: activeRemoteSlot })
            }
          />

          {/* Top Action Toolbar */}
          <div className="shrink-0 flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  onSaveScreenTime({
                    dailyLimitMinutes: dailyLimit,
                    downtimeEnabled: downtime,
                    blockedPackages: blockedPkgs,
                  })
                }
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-xl wl-btn-primary whitespace-nowrap shrink-0"
              >
                <Clock className="w-3.5 h-3.5" />
                Save &amp; Push Policy
              </button>
              <button
                type="button"
                onClick={() => onUpdatePreferences({ deviceName: deviceNameDraft })}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-xl wl-btn-secondary whitespace-nowrap shrink-0"
              >
                <Pencil className="w-3.5 h-3.5 text-slate-400" />
                Rename Device
              </button>
            </div>

            <div className="flex items-center gap-2 text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
              <span>
                {filteredApps.length} apps · {blockedPkgs.length} blocked
              </span>
              {remoteState.status === 'CONNECTED' && remoteState.metrics.activeAppName && (
                <span>· Active: {remoteState.metrics.activeAppName}</span>
              )}
            </div>
          </div>

          <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-3 items-stretch overflow-hidden">
            {/* Left Pane: App Management & System Keys */}
            <section className="lg:col-span-6 wl-pane h-full min-h-0">
              <div className="wl-pane-header">
                <div className="flex items-center gap-3 min-w-0">
                  <AppWindow className="w-5 h-5 text-blue-600 dark:text-[#38BDF8] shrink-0" />
                  <div className="min-w-0">
                    <h2 className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                      Installed Apps &amp; System Keys
                    </h2>
                    <p className="text-xs font-mono text-slate-500 dark:text-slate-400 truncate">
                      {remoteState.status === 'CONNECTED' && remoteState.metrics.activeAppName
                        ? `Foreground: ${remoteState.metrics.activeAppName}`
                        : 'Remote Launcher & Blocklist'}
                    </p>
                  </div>
                </div>
              </div>

              <div className="wl-pane-toolbar">
                <div className="relative flex-1 min-w-0">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={appFilter}
                    onChange={(e) => setAppFilter(e.target.value)}
                    placeholder="Search app name or package ID..."
                    className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-[#22304A] bg-slate-50 dark:bg-[#0B1120] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#2B7FFF]"
                  />
                </div>
              </div>

              <div className="flex-1 min-h-0 overflow-x-auto overflow-y-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-[#22304A] text-xs font-medium text-slate-500 dark:text-slate-400 bg-slate-50/60 dark:bg-[#0E1525]/60">
                      <th className="py-2.5 pl-4 pr-2">Application</th>
                      <th className="py-2.5 px-2">Today</th>
                      <th className="py-2.5 pr-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-[#1E293B] text-xs">
                    {filteredApps.map((app) => (
                      <tr key={app.packageName} className="hover:bg-slate-50 dark:hover:bg-[#19243C]/60">
                        <td className="py-2.5 pl-4 pr-2 max-w-[200px]">
                          <p className="font-medium text-slate-900 dark:text-white truncate">{app.appName}</p>
                          <p className="font-mono text-[11px] text-slate-500 truncate">{app.packageName}</p>
                        </td>
                        <td className="py-2.5 px-2 font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
                          {app.dailyMinutesUsed}m
                        </td>
                        <td className="py-2.5 pr-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                onSendControl({ type: 'launch_app_request', packageName: app.packageName })
                              }
                              className="px-2.5 py-1 text-xs font-semibold rounded-lg wl-btn-secondary whitespace-nowrap shrink-0"
                            >
                              Launch
                            </button>
                            <button
                              type="button"
                              onClick={() => toggleBlockedPkg(app.packageName)}
                              className={`px-2.5 py-1 text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 ${
                                blockedPkgs.includes(app.packageName)
                                  ? 'bg-red-600 text-white hover:bg-red-700'
                                  : 'wl-btn-secondary text-slate-500'
                              }`}
                            >
                              {blockedPkgs.includes(app.packageName) ? 'Blocked' : 'Block'}
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="p-3 border-t border-slate-200/70 dark:border-[#1E293B] flex flex-wrap gap-1.5">
                {(
                  [
                    'BACK',
                    'HOME',
                    'RECENTS',
                    'NOTIFICATIONS',
                    'POWER_DIALOG',
                    'VOLUME_UP',
                    'VOLUME_DOWN',
                    'LOCK_SCREEN',
                  ] as SystemActionType[]
                ).map((action) => (
                  <button
                    key={action}
                    type="button"
                    onClick={() => onSendSystemAction(action)}
                    className="px-2.5 py-1.5 text-[11px] font-mono rounded-lg wl-btn-icon whitespace-nowrap shrink-0"
                  >
                    {action}
                  </button>
                ))}
              </div>

              <div className="wl-pane-footer">
                <span>{filteredApps.length} packages</span>
                <span>{blockedPkgs.length} restricted</span>
              </div>
            </section>

            {/* Right Column: Screen Time & Connection Preferences Panes */}
            <section className="lg:col-span-6 h-full min-h-0 flex flex-col gap-3 overflow-y-auto">
              <div className="wl-pane">
                <div className="wl-pane-header">
                  <div className="flex items-center gap-3">
                    <Clock className="w-5 h-5 text-blue-600 dark:text-[#38BDF8]" />
                    <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                      Screen Time Policy
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onSaveScreenTime({
                        dailyLimitMinutes: dailyLimit,
                        downtimeEnabled: downtime,
                        blockedPackages: blockedPkgs,
                      })
                    }
                    className="px-3 py-1.5 text-xs rounded-lg wl-btn-contrast shrink-0"
                  >
                    Save Policy
                  </button>
                </div>

                <div className="p-4 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <label className="space-y-1.5">
                    <span className="text-slate-500 dark:text-slate-400 font-medium">Daily Limit (Minutes)</span>
                    <input
                      type="number"
                      min={15}
                      max={720}
                      value={dailyLimit}
                      onChange={(e) => setDailyLimit(Number(e.target.value))}
                      className="w-full px-3 py-1.5 text-sm font-mono rounded-lg border border-slate-200 dark:border-[#22304A] bg-slate-50 dark:bg-[#0B1120] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#2B7FFF]"
                    />
                  </label>

                  <label className="flex items-center justify-between px-3 py-2 rounded-lg border border-slate-200 dark:border-[#22304A] bg-slate-50 dark:bg-[#0E1525] self-end">
                    <span className="font-medium text-slate-700 dark:text-slate-200">Downtime Enforcement</span>
                    <input
                      type="checkbox"
                      checked={downtime}
                      onChange={(e) => setDowntime(e.target.checked)}
                      className="w-4 h-4 accent-blue-600"
                    />
                  </label>
                </div>

                <div className="wl-pane-footer">
                  <span>Limit {dailyLimit}m / day</span>
                  <span>Downtime {downtime ? 'ON' : 'OFF'}</span>
                </div>
              </div>

              <div className="wl-pane">
                <div className="wl-pane-header">
                  <div className="flex items-center gap-3">
                    <Settings className="w-5 h-5 text-blue-600 dark:text-[#38BDF8]" />
                    <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                      Device, Stream &amp; Auto-Connect Settings
                    </h2>
                  </div>
                </div>

                <div className="p-4 space-y-3 text-xs">
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={deviceNameDraft}
                      onChange={(e) => setDeviceNameDraft(e.target.value)}
                      className="flex-1 px-3 py-1.5 text-sm rounded-lg border border-slate-200 dark:border-[#22304A] bg-slate-50 dark:bg-[#0B1120] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#2B7FFF]"
                    />
                    <button
                      type="button"
                      onClick={() => onUpdatePreferences({ deviceName: deviceNameDraft })}
                      className="px-3.5 py-2 text-xs font-semibold rounded-xl wl-btn-secondary whitespace-nowrap shrink-0"
                    >
                      Rename
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <label className="space-y-1">
                      <span className="text-slate-500 dark:text-slate-400">Default Trust Window</span>
                      <select
                        value={preferences.defaultTrustDuration}
                        onChange={(e) =>
                          onUpdatePreferences({
                            defaultTrustDuration: e.target.value as TrustDurationKey,
                          })
                        }
                        className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-[#22304A] bg-slate-50 dark:bg-[#0B1120] text-slate-900 dark:text-white"
                      >
                        <option value="ONE_HOUR">1 Hour</option>
                        <option value="TWENTY_FOUR_HOURS">24 Hours</option>
                        <option value="SEVEN_DAYS">7 Days</option>
                        <option value="UNTIL_REVOKED">Infinite (Until Revoked)</option>
                      </select>
                    </label>

                    <label className="space-y-1">
                      <span className="text-slate-500 dark:text-slate-400">Stream Quality Preset</span>
                      <select
                        value={preferences.streamQualityPreset}
                        onChange={(e) =>
                          onUpdatePreferences({
                            streamQualityPreset: e.target.value as StreamQualityPreset,
                          })
                        }
                        className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-[#22304A] bg-slate-50 dark:bg-[#0B1120] text-slate-900 dark:text-white"
                      >
                        <option value="AUTO_ADAPTIVE">Auto Adaptive</option>
                        <option value="LOW_LATENCY_720P">Low Latency (720p)</option>
                        <option value="CRISP_1080P">Crisp Detail (1080p)</option>
                      </select>
                    </label>

                    <label className="space-y-1">
                      <span className="text-slate-500 dark:text-slate-400">Default Touch Mode</span>
                      <select
                        value={preferences.defaultTouchMode}
                        onChange={(e) =>
                          onUpdatePreferences({
                            defaultTouchMode: e.target.value as TouchControlMode,
                          })
                        }
                        className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-[#22304A] bg-slate-50 dark:bg-[#0B1120] text-slate-900 dark:text-white"
                      >
                        <option value="DIRECT_TOUCH">Direct Touch</option>
                        <option value="TRACKPAD_CURSOR">Trackpad</option>
                      </select>
                    </label>

                    <label className="flex items-center justify-between p-2.5 rounded-lg border border-slate-200 dark:border-[#22304A] bg-slate-50 dark:bg-[#0E1525] self-end">
                      <span>Auto-Reconnect Trusted</span>
                      <input
                        type="checkbox"
                        checked={preferences.autoReconnectTrusted}
                        onChange={(e) =>
                          onUpdatePreferences({ autoReconnectTrusted: e.target.checked })
                        }
                        className="w-4 h-4 accent-blue-600"
                      />
                    </label>

                    <label className="flex items-center justify-between p-2.5 rounded-lg border border-slate-200 dark:border-[#22304A] bg-slate-50 dark:bg-[#0E1525]">
                      <span>Auto-Host on Wi-Fi / LAN</span>
                      <input
                        type="checkbox"
                        checked={preferences.autoHostOnLan}
                        onChange={(e) =>
                          onUpdatePreferences({ autoHostOnLan: e.target.checked })
                        }
                        className="w-4 h-4 accent-blue-600"
                      />
                    </label>

                    <label className="flex items-center justify-between p-2.5 rounded-lg border border-slate-200 dark:border-[#22304A] bg-slate-50 dark:bg-[#0E1525]">
                      <span>Same-LAN Auto-Approve</span>
                      <input
                        type="checkbox"
                        checked={preferences.autoApproveSameLan}
                        onChange={(e) =>
                          onUpdatePreferences({ autoApproveSameLan: e.target.checked })
                        }
                        className="w-4 h-4 accent-blue-600"
                      />
                    </label>
                  </div>
                </div>
              </div>
            </section>
          </div>

          <PageStatusBanner
            headline="Ready to synchronize app policies and stream controls."
            description="Policy changes apply immediately across paired WireProtocol peers."
            isConnected={isRemoteConnected}
            isLanReady={hostDiscoverable}
          />
        </div>
      )}

      {/* Sub-Tab 5: Trusted Devices & Connection History (File Manager Dual-Pane Style) */}
      {subTab === 'trusted' && (() => {
        const qTrusted = trustedSearch.trim().toLowerCase();
        const visibleTrusted = qTrusted
          ? trustedPeers.filter(
              (p) =>
                p.deviceName.toLowerCase().includes(qTrusted) ||
                p.host.toLowerCase().includes(qTrusted) ||
                p.fingerprint.toLowerCase().includes(qTrusted)
            )
          : trustedPeers;
        const visibleHistory = qTrusted
          ? connectionHistory.filter(
              (h) =>
                h.peerName.toLowerCase().includes(qTrusted) ||
                h.host.toLowerCase().includes(qTrusted) ||
                h.outcome.toLowerCase().includes(qTrusted)
            )
          : connectionHistory;

        return (
          <div className="flex-1 min-h-0 flex flex-col gap-3 overflow-hidden">
            <PageHeaderBanner
              icon={Shield}
              title="Trusted & History"
              subtitle="Review ECDSA P-256 certificate fingerprints, trust windows, and LAN connection logs"
              connectedPeerName={
                isRemoteConnected && remoteState.status === 'CONNECTED'
                  ? remoteState.metrics.peerName
                  : null
              }
              connectedPeerPlatform={
                isRemoteConnected && remoteState.status === 'CONNECTED'
                  ? remoteState.metrics.peerPlatform
                  : null
              }
              hostDiscoverable={hostDiscoverable}
              onDeviceCardClick={() =>
                isRemoteConnected
                  ? onOpenViewer(false)
                  : onAutoConnectLan?.({ slotIndex: activeRemoteSlot })
              }
            />

            {/* Top Action Toolbar */}
            <div className="shrink-0 flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-2">
                {onAutoConnectLan && (
                  <button
                    type="button"
                    disabled={lanScanning}
                    onClick={() => onAutoConnectLan({ slotIndex: activeRemoteSlot })}
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-xl wl-btn-primary disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    <Wifi className="w-3.5 h-3.5" />
                    Auto-Connect LAN
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowQrModal(true)}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-xl wl-btn-secondary whitespace-nowrap shrink-0"
                >
                  <QrCode className="w-3.5 h-3.5 text-slate-400" />
                  Add Trusted QR Peer
                </button>
                {connectionHistory.length > 0 && (
                  <button
                    type="button"
                    onClick={onClearConnectionHistory}
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-xl wl-btn-secondary text-red-600 dark:text-red-400 whitespace-nowrap shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Clear History
                  </button>
                )}
              </div>

              <span className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                {trustedPeers.length} trusted · {connectionHistory.length} sessions
              </span>
            </div>

            <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-3 items-stretch overflow-hidden">
              {/* Left Pane: Trusted Devices */}
              <section className="lg:col-span-6 wl-pane h-full min-h-0">
                <div className="wl-pane-header">
                  <div className="flex items-center gap-3 min-w-0">
                    <Shield className="w-5 h-5 text-blue-600 dark:text-[#38BDF8] shrink-0" />
                    <div className="min-w-0">
                      <h2 className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                        Trusted Certificates ({visibleTrusted.length})
                      </h2>
                      <p className="text-xs font-mono text-slate-500 dark:text-slate-400 truncate">
                        ECDSA P-256 SHA-256 Fingerprints
                      </p>
                    </div>
                  </div>
                </div>

                <div className="wl-pane-toolbar">
                  <div className="relative flex-1 min-w-0">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={trustedSearch}
                      onChange={(e) => setTrustedSearch(e.target.value)}
                      placeholder="Filter trusted peers or history..."
                      className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-[#22304A] bg-slate-50 dark:bg-[#0B1120] text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#2B7FFF]"
                    />
                  </div>
                </div>

                <div className="flex-1 min-h-0 overflow-y-auto">
                  {visibleTrusted.length === 0 ? (
                    <p className="py-16 px-6 text-center text-xs text-slate-500">
                      No trusted peers saved yet. Pairing with a peer stores its ECDSA fingerprint here.
                    </p>
                  ) : (
                    <div className="divide-y divide-slate-100 dark:divide-[#1E293B]">
                      {visibleTrusted.map((peer) => {
                        const expired = peer.expiresAtMs !== null && Date.now() >= peer.expiresAtMs;
                        const statusText = peer.isRevoked
                          ? 'Revoked'
                          : expired
                          ? 'Expired'
                          : 'Trusted Active';
                        return (
                          <div key={peer.peerId} className="p-4 space-y-2 hover:bg-slate-50 dark:hover:bg-[#19243C]/60">
                            <div className="flex items-center justify-between gap-2">
                              <div className="min-w-0">
                                <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                                  {peer.deviceName}
                                </p>
                                <p className="text-xs font-mono text-slate-500 truncate">
                                  {peer.platform} · {peer.host}:{peer.port} · {statusText}
                                </p>
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => onRevokePeer(peer.peerId)}
                                  className="px-2.5 py-1 text-xs font-semibold rounded-lg wl-btn-secondary text-amber-600 dark:text-amber-400 whitespace-nowrap shrink-0"
                                >
                                  Revoke
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onDeleteTrustedPeer(peer.peerId)}
                                  className="p-1.5 rounded-lg text-slate-400 hover:text-red-500"
                                  aria-label="Delete peer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                            <div className="flex items-center justify-between text-xs">
                              <span className="font-mono text-slate-400 truncate max-w-[220px]">
                                FP: {peer.fingerprint}
                              </span>
                              <select
                                value={peer.durationKey}
                                onChange={(e) =>
                                  onUpdatePeerDuration(peer.peerId, e.target.value as TrustDurationKey)
                                }
                                className="px-2 py-1 rounded-lg border border-slate-200 dark:border-[#22304A] bg-slate-50 dark:bg-[#0B1120]"
                              >
                                <option value="ONE_HOUR">1 Hour</option>
                                <option value="TWENTY_FOUR_HOURS">24 Hours</option>
                                <option value="SEVEN_DAYS">7 Days</option>
                                <option value="UNTIL_REVOKED">Until Revoked</option>
                              </select>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div className="wl-pane-footer">
                  <span>{visibleTrusted.length} certificate(s)</span>
                  <span>Mutual TLS Trust Store</span>
                </div>
              </section>

              {/* Right Pane: Connection History */}
              <section className="lg:col-span-6 wl-pane h-full min-h-0">
                <div className="wl-pane-header">
                  <div className="flex items-center gap-3 min-w-0">
                    <History className="w-5 h-5 text-slate-500 dark:text-slate-300 shrink-0" />
                    <div className="min-w-0">
                      <h2 className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                        Connection History ({visibleHistory.length})
                      </h2>
                      <p className="text-xs font-mono text-slate-500 dark:text-slate-400 truncate">
                        Host &amp; Controller Session Ledger
                      </p>
                    </div>
                  </div>
                  {connectionHistory.length > 0 && (
                    <button
                      type="button"
                      onClick={onClearConnectionHistory}
                      className="px-3 py-1.5 text-xs rounded-lg wl-btn-contrast shrink-0"
                    >
                      Clear Ledger
                    </button>
                  )}
                </div>

                <div className="flex-1 min-h-0 overflow-x-auto overflow-y-auto">
                  {visibleHistory.length === 0 ? (
                    <p className="py-16 px-6 text-center text-xs text-slate-500">
                      Completed Host &amp; Controller sessions will appear here.
                    </p>
                  ) : (
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 dark:border-[#22304A] text-xs font-medium text-slate-500 dark:text-slate-400 bg-slate-50/60 dark:bg-[#0E1525]/60">
                          <th className="py-2.5 pl-4 pr-2">Peer &amp; Role</th>
                          <th className="py-2.5 px-2">Endpoint / Outcome</th>
                          <th className="py-2.5 pr-4 text-right">Time</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-[#1E293B] text-xs">
                        {visibleHistory.map((item) => (
                          <tr key={item.id} className="hover:bg-slate-50 dark:hover:bg-[#19243C]/60">
                            <td className="py-2.5 pl-4 pr-2">
                              <p className="font-medium text-slate-900 dark:text-white truncate">{item.peerName}</p>
                              <p className="font-mono text-[11px] text-slate-500">{item.sessionRole}</p>
                            </td>
                            <td className="py-2.5 px-2 font-mono text-slate-500 dark:text-slate-400">
                              <p className="truncate">{item.host}:{item.port}</p>
                              <p className="text-[11px] truncate">{item.outcome}</p>
                            </td>
                            <td className="py-2.5 pr-4 text-right font-mono text-slate-400 tabular-nums whitespace-nowrap">
                              {formatClockTime(item.startedAtMs)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>

                <div className="wl-pane-footer">
                  <span>{visibleHistory.length} recorded session(s)</span>
                  <span>Local Store</span>
                </div>
              </section>
            </div>

            <PageStatusBanner
              headline="Mutual TLS certificate pinning active."
              description="Revoke or adjust trust windows at any time without restarting Host Mode."
              isConnected={isRemoteConnected}
              isLanReady={hostDiscoverable}
            />
          </div>
        );
      })()}

      {/* Full Packet Logs Modal with Filter, Search, Export & Clear */}
      {showFullLogsModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/75 flex items-center justify-center p-4"
          onClick={() => setShowFullLogsModal(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl wl-pane shadow-2xl"
          >
            <div className="wl-pane-header flex-wrap">
              <div className="flex items-center gap-2">
                <Activity className="w-4 h-4 text-blue-600 dark:text-[#38BDF8]" />
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Full WireProtocol &amp; UDP 47899 Packet Stream (0x574C)
                </h3>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const blob = new Blob([JSON.stringify(protocolLogs, null, 2)], {
                      type: 'application/json',
                    });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = `wifilink-protocol-logs-${Date.now()}.json`;
                    a.click();
                    URL.revokeObjectURL(url);
                  }}
                  disabled={protocolLogs.length === 0}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs rounded-lg wl-btn-secondary disabled:opacity-40"
                >
                  <Download className="w-3.5 h-3.5" />
                  Export JSON
                </button>
                <button
                  type="button"
                  onClick={onClearProtocolLogs}
                  disabled={protocolLogs.length === 0}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs rounded-lg wl-btn-secondary text-red-600 dark:text-red-400 disabled:opacity-40"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Clear
                </button>
                <button
                  type="button"
                  onClick={() => setShowFullLogsModal(false)}
                  className="p-1.5 rounded-lg wl-btn-icon"
                  aria-label="Close packet logs"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="wl-pane-toolbar">
              <div className="flex items-center gap-1">
                {(['ALL', 'TLS_WIRE', 'WS_RELAY', 'UDP_LAN'] as const).map((ch) => (
                  <button
                    key={ch}
                    type="button"
                    onClick={() => setLogChannelFilter(ch)}
                    className={`px-2.5 py-1 text-[11px] font-mono rounded-md ${
                      logChannelFilter === ch ? 'wl-btn-primary' : 'wl-btn-icon'
                    }`}
                  >
                    {ch}
                  </button>
                ))}
              </div>
              <input
                type="text"
                value={logSearchQuery}
                onChange={(e) => setLogSearchQuery(e.target.value)}
                placeholder="Filter type or summary..."
                className="flex-1 min-w-[160px] px-2.5 py-1 text-xs rounded-lg border border-slate-200 dark:border-[#22304A] bg-slate-50 dark:bg-[#0B1120] text-slate-900 dark:text-white"
              />
            </div>

            <div className="p-4 max-h-[60vh] overflow-y-auto space-y-2">
              {(() => {
                const q = logSearchQuery.trim().toLowerCase();
                const visibleLogs = protocolLogs.filter((log) => {
                  if (logChannelFilter !== 'ALL' && log.channel !== logChannelFilter) return false;
                  if (q && !log.type.toLowerCase().includes(q) && !log.summary.toLowerCase().includes(q)) {
                    return false;
                  }
                  return true;
                });
                if (visibleLogs.length === 0) {
                  return (
                    <p className="py-10 text-center text-xs text-slate-500">
                      No matching protocol packets logged.
                    </p>
                  );
                }
                return visibleLogs.map((log) => (
                  <div
                    key={log.id}
                    className="px-3.5 py-2.5 rounded-lg bg-slate-50 dark:bg-[#0E1525] border border-slate-200/70 dark:border-[#1E293B] text-xs font-mono space-y-0.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={
                          log.direction === 'IN'
                            ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                            : 'text-blue-600 dark:text-[#60A5FA] font-semibold'
                        }
                      >
                        {log.direction} · {log.channel} · {log.type}
                      </span>
                      <span className="text-slate-400 tabular-nums">
                        {formatClockTime(log.timestampMs)}
                      </span>
                    </div>
                    <p className="text-slate-500 dark:text-slate-400 break-all">{log.summary}</p>
                  </div>
                ));
              })()}
            </div>
          </div>
        </div>
      )}

      {/* QR Code & URI Pairing Modal */}
      {showQrModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/70 flex items-center justify-center p-4"
          onClick={() => setShowQrModal(false)}
        >
          <form
            onSubmit={handleQrSubmit}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white dark:bg-[#141D2F] border border-slate-200 dark:border-[#22304A] rounded-xl p-5 space-y-3.5"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <QrCode className="w-4 h-4 text-blue-600 dark:text-[#38BDF8]" />
                <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                  Pair via QR Code
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowQrModal(false)}
                aria-label="Close QR pairing modal"
              >
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>

            {(() => {
              const typedUri = qrUriInput.trim();
              const qrValue =
                typedUri.startsWith('wifilink://')
                  ? typedUri
                  : hostPairingQrUri || null;
              const isShowingInputUri = typedUri.startsWith('wifilink://');

              return qrValue ? (
                <div className="rounded-xl border border-slate-200 dark:border-[#22304A] bg-slate-50/80 dark:bg-[#0B1120] p-3.5 flex flex-col sm:flex-row items-center gap-4">
                  <div className="shrink-0">
                    <QrCodeBox value={qrValue} size={136} />
                  </div>
                  <div className="flex-1 min-w-0 space-y-2 text-center sm:text-left">
                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-blue-600 dark:text-[#38BDF8]">
                        {isShowingInputUri ? 'Target Device QR' : 'Scan with WiFiLink App'}
                      </p>
                      <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                        {isShowingInputUri
                          ? 'Generated from the URI entered below.'
                          : 'Point your phone camera or WiFiLink scanner on the same Wi-Fi.'}
                      </p>
                    </div>

                    {!isShowingInputUri && (
                      <div className="space-y-1 text-xs font-mono text-slate-500 dark:text-slate-400">
                        <div className="truncate">
                          {localIpv4 || '127.0.0.1'}:{hostPort || 49152}
                        </div>
                        {hostPin && (
                          <div className="flex items-center justify-center sm:justify-start gap-2">
                            <span className="text-slate-400">PIN:</span>
                            <span className="font-bold text-slate-900 dark:text-white tracking-widest">
                              {hostPin}
                            </span>
                            {onRotateHostPin && (
                              <button
                                type="button"
                                onClick={() => onRotateHostPin()}
                                className="p-1 rounded hover:bg-slate-200 dark:hover:bg-[#1B263B]"
                                title="Rotate PIN"
                                aria-label="Rotate PIN"
                              >
                                <RefreshCw className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await navigator.clipboard.writeText(qrValue);
                          setCopiedQrUri(true);
                          window.setTimeout(() => setCopiedQrUri(false), 1600);
                        } catch {
                          // ignore clipboard errors
                        }
                      }}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold rounded-lg wl-btn-secondary"
                    >
                      {copiedQrUri ? (
                        <Check className="w-3 h-3 text-emerald-500" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                      {copiedQrUri ? 'Copied URI' : 'Copy QR URI'}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="rounded-xl border border-dashed border-slate-300 dark:border-[#22304A] bg-slate-50/60 dark:bg-[#0B1120] p-4 text-center space-y-2">
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Host beacon is offline. Enable Host QR to display a scannable QR code.
                  </p>
                  {onToggleHostDiscoverable && (
                    <button
                      type="button"
                      onClick={() => onToggleHostDiscoverable(true)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg wl-btn-primary"
                    >
                      <QrCode className="w-3.5 h-3.5" />
                      Generate QR Code
                    </button>
                  )}
                </div>
              );
            })()}

            <div className="space-y-1.5">
              <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Or paste remote <span className="font-mono">wifilink://pair</span> URI
              </label>
              <textarea
                rows={2}
                value={qrUriInput}
                onChange={(e) => setQrUriInput(e.target.value)}
                placeholder="wifilink://pair?id=...&name=...&host=...&port=49152&fp=...&pin=..."
                required
                className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-[#22304A] bg-slate-50 dark:bg-[#0B1120] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#2B7FFF]"
              />
            </div>

            {qrError && <p className="text-xs text-red-500">{qrError}</p>}

            <button
              type="submit"
              className="w-full py-2.5 text-sm font-semibold rounded-lg wl-btn-primary"
            >
              Verify & Pair
            </button>
          </form>
        </div>
      )}

      {/* Save Note Modal */}
      {showNoteModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/70 flex items-center justify-center p-4"
          onClick={() => setShowNoteModal(false)}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!noteName.trim()) return;
              onCreateNote(noteName.trim(), noteBody);
              setNoteName('');
              setNoteBody('');
              setShowNoteModal(false);
            }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white dark:bg-[#141D2F] border border-slate-200 dark:border-[#22304A] rounded-xl p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <FilePlus2 className="w-4 h-4 text-blue-600 dark:text-[#38BDF8]" />
                <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                  Save Note to Shared Storage
                </h3>
              </div>
              <button type="button" onClick={() => setShowNoteModal(false)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <label className="block space-y-1">
                <span className="text-slate-500 dark:text-slate-400">Filename</span>
                <input
                  type="text"
                  autoFocus
                  required
                  value={noteName}
                  onChange={(e) => setNoteName(e.target.value)}
                  placeholder="notes.txt"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-[#22304A] bg-slate-50 dark:bg-[#0B1120] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#2B7FFF]"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-slate-500 dark:text-slate-400">Note Content</span>
                <textarea
                  rows={5}
                  value={noteBody}
                  onChange={(e) => setNoteBody(e.target.value)}
                  placeholder="Type or paste text to save..."
                  className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-[#22304A] bg-slate-50 dark:bg-[#0B1120] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#2B7FFF]"
                />
              </label>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowNoteModal(false)}
                className="px-3.5 py-2 text-xs font-semibold rounded-lg wl-btn-secondary"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold rounded-lg wl-btn-primary"
              >
                Save Note
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Local or Remote File Preview Modal */}
      {activePreview && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/70 flex items-center justify-center p-4"
          onClick={dismissActivePreview}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl wl-pane shadow-2xl"
          >
            <div className="wl-pane-header">
              <span className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                {activePreview.fileName}
              </span>
              <button
                type="button"
                onClick={dismissActivePreview}
                className="p-1.5 rounded-lg wl-btn-icon"
                aria-label="Close file preview"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 max-h-[65vh] overflow-auto">
              {activePreview.imageDataUrl ? (
                <img
                  src={activePreview.imageDataUrl}
                  alt={activePreview.fileName}
                  className="max-h-[55vh] mx-auto rounded-lg"
                />
              ) : activePreview.textPreview !== null ? (
                <pre className="text-xs font-mono whitespace-pre-wrap text-slate-800 dark:text-slate-200">
                  {activePreview.textPreview}
                </pre>
              ) : (
                <p className="text-sm text-slate-500">{activePreview.error}</p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Rename File or Folder Modal */}
      {renameTarget && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/70 flex items-center justify-center p-4"
          onClick={() => setRenameTarget(null)}
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const trimmed = renameDraft.trim();
              if (!trimmed || trimmed === renameTarget.currentName) {
                setRenameTarget(null);
                return;
              }
              const ok =
                renameTarget.scope === 'local'
                  ? await onRenameFile(renameTarget.relativePath, trimmed)
                  : await onRenameRemoteFile(renameTarget.relativePath, trimmed);
              if (ok) {
                setRenameTarget(null);
              }
            }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm wl-pane shadow-2xl"
          >
            <div className="wl-pane-header">
              <div className="flex items-center gap-2">
                <Pencil className="w-4 h-4 text-blue-600 dark:text-[#38BDF8]" />
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Rename {renameTarget.scope === 'remote' ? 'Remote' : 'Desktop'} Item
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setRenameTarget(null)}
                className="p-1.5 rounded-lg wl-btn-icon"
                aria-label="Close rename modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 space-y-4">
              <input
                type="text"
                autoFocus
                required
                value={renameDraft}
                onChange={(e) => setRenameDraft(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-[#22304A] bg-slate-50 dark:bg-[#0B1120] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#2B7FFF]"
              />
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setRenameTarget(null)}
                  className="px-3 py-1.5 text-xs font-semibold rounded-lg wl-btn-secondary"
                >
                  Cancel
                </button>
                <button type="submit" className="px-4 py-1.5 text-xs font-semibold rounded-lg wl-btn-primary">
                  Save Name
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

function FileTypeIcon({ entry }: { entry: RemoteFileEntry }) {
  if (entry.isDirectory) {
    return <Folder className="w-4 h-4 text-amber-400 fill-amber-400/20 shrink-0" />;
  }
  const ext = entry.name.split('.').pop()?.toLowerCase() || '';
  if (ext === 'apk') {
    return (
      <span className="w-4 h-4 rounded bg-emerald-500/20 border border-emerald-500/40 text-emerald-500 dark:text-emerald-400 inline-flex items-center justify-center shrink-0">
        <FileCode2 className="w-3 h-3" />
      </span>
    );
  }
  if (ext === 'pdf') {
    return <FileText className="w-4 h-4 text-rose-400 shrink-0" />;
  }
  if (['zip', 'tar', 'gz', 'rar', '7z'].includes(ext)) {
    return <FileArchive className="w-4 h-4 text-amber-300 shrink-0" />;
  }
  if (['mp3', 'wav', 'webm', 'ogg', 'm4a'].includes(ext)) {
    return <FileAudio className="w-4 h-4 text-[#60A5FA] shrink-0" />;
  }
  if (['jpg', 'jpeg', 'png', 'gif', 'webp', 'svg'].includes(ext)) {
    return <FileImage className="w-4 h-4 text-[#38BDF8] shrink-0" />;
  }
  return <FileText className="w-4 h-4 text-slate-400 dark:text-slate-300 shrink-0" />;
}
