import {
  Activity,
  AlertCircle,
  AppWindow,
  ArrowDown,
  ArrowLeftRight,
  ArrowRight,
  ArrowUp,
  Check,
  CheckCircle2,
  Clock,
  Crown,
  Download,
  ExternalLink,
  Eye,
  FileArchive,
  FileAudio,
  FileImage,
  FilePlus2,
  FileText,
  Filter,
  Folder,
  FolderPlus,
  Headphones,
  History,
  Info,
  Laptop,
  LayoutGrid,
  Link2,
  List,
  Mic,
  Monitor,
  MonitorSmartphone,
  Pencil,
  QrCode,
  Radar,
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
  DesktopPreferences,
  DiscoveredPeer,
  FilePreviewData,
  InstalledAppSummary,
  PeerProbeResult,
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

export type RemoteSubTab = 'devices' | 'files' | 'audio' | 'controls' | 'trusted';

interface RemoteDashboardViewProps {
  activeSubTab?: RemoteSubTab;
  onChangeSubTab?: (tab: RemoteSubTab) => void;
  requestedModal?: 'qr' | 'manual' | null;
  onClearRequestedModal?: () => void;
  preferences: DesktopPreferences;
  discoveredPeers: DiscoveredPeer[];
  lanScanning: boolean;
  trustedPeers: TrustedPeerRecord[];
  connectionHistory: ConnectionHistoryRecord[];
  remoteState: RemoteConnectionState;
  hostDiscoverable: boolean;
  hostPort: number | null;
  localFiles: RemoteFileEntry[];
  localPath: string;
  remoteFiles: RemoteFileEntry[];
  remotePath: string;
  filePreview: FilePreviewData | null;
  remoteFilePreview: FilePreviewData | null;
  installedApps: InstalledAppSummary[];
  screenTimePolicy: ScreenTimePolicy;
  recordings: AudioRecordingItem[];
  audioState: RemoteAudioState;
  protocolLogs: ProtocolLogEntry[];
  onRescanLan: () => void;
  onAutoConnectLan?: () => Promise<void> | void;
  onConnectManual: (params: {
    peerId?: string;
    deviceName?: string;
    platform?: string;
    host: string;
    port: number;
    pin?: string;
    durationKey: TrustDurationKey;
  }) => void;
  onConnectQrUri: (uri: string, duration: TrustDurationKey) => Promise<{ ok: boolean; error?: string }>;
  onSubmitPin: (pin: string, duration: TrustDurationKey) => void;
  onDisconnect: () => void;
  onOpenViewer: (viewOnly: boolean) => void;
  onOpenMobileBridge: () => void;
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
  onRefreshRecordings: () => void;
  onUploadRecording: (blob: Blob, filename: string) => Promise<void>;
  onDeleteRecording: (name: string) => void;
  onSaveScreenTime: (policy: ScreenTimePolicy) => void;
  onSendControl: (payload: Record<string, unknown>) => void;
  onSendSystemAction: (action: SystemActionType) => void;
  onProbePeer: (host: string, port: number) => Promise<PeerProbeResult>;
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
  hostDiscoverable,
  hostPort,
  localFiles,
  localPath,
  remoteFiles,
  remotePath,
  filePreview,
  remoteFilePreview,
  installedApps,
  screenTimePolicy,
  recordings,
  audioState,
  protocolLogs,
  onRescanLan,
  onAutoConnectLan,
  onConnectManual,
  onConnectQrUri,
  onSubmitPin,
  onDisconnect,
  onOpenViewer,
  onOpenMobileBridge,
  onOpenHostMode,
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
  onRefreshRecordings,
  onUploadRecording,
  onDeleteRecording,
  onSaveScreenTime,
  onSendControl,
  onSendSystemAction,
  onProbePeer,
  onClearProtocolLogs,
}: RemoteDashboardViewProps) {
  const [internalSubTab, setInternalSubTab] = useState<RemoteSubTab>('devices');
  const subTab = activeSubTab ?? internalSubTab;
  const setSubTab = (tab: RemoteSubTab) => {
    setInternalSubTab(tab);
    onChangeSubTab?.(tab);
  };

  const [fileSource, setFileSource] = useState<'local' | 'remote'>('local');
  const [showManualModal, setShowManualModal] = useState(false);
  const [showQrModal, setShowQrModal] = useState(false);
  const [showFullLogsModal, setShowFullLogsModal] = useState(false);
  const [manualHost, setManualHost] = useState('192.168.1.');
  const [manualPort, setManualPort] = useState('49152');
  const [manualPin, setManualPin] = useState('');
  const [probingManual, setProbingManual] = useState(false);
  const [manualProbeResult, setManualProbeResult] = useState<PeerProbeResult | null>(null);
  const [qrUriInput, setQrUriInput] = useState('');
  const [qrError, setQrError] = useState<string | null>(null);
  const [pinPromptInput, setPinPromptInput] = useState('');
  const [trustDuration, setTrustDuration] = useState<TrustDurationKey>(preferences.defaultTrustDuration);

  // Logs filter & search
  const [logChannelFilter, setLogChannelFilter] = useState<'ALL' | 'TLS_WIRE' | 'WS_RELAY' | 'UDP_LAN'>('ALL');
  const [logSearchQuery, setLogSearchQuery] = useState('');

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
    } else if (requestedModal === 'manual') {
      setShowManualModal(true);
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
      else if (showManualModal) setShowManualModal(false);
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
    showManualModal,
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
      setShowManualModal(true);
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

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const portNum = Number(manualPort) || 49152;
    onConnectManual({
      host: manualHost.trim(),
      port: portNum,
      pin: manualPin.trim() || undefined,
      durationKey: trustDuration,
    });
    setShowManualModal(false);
  };

  const handleQrSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setQrError(null);
    const res = await onConnectQrUri(qrUriInput.trim(), trustDuration);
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

  const subTabs = [
    { id: 'devices', label: 'Devices & Connect', icon: Monitor },
    { id: 'files', label: 'File Manager', icon: Folder },
    { id: 'audio', label: 'Audio & Recorder', icon: Mic },
    { id: 'controls', label: 'Apps, Screen Time & Settings', icon: LayoutGrid },
    { id: 'trusted', label: 'Trusted & History', icon: Shield },
  ] as const;

  return (
    <div className="slide-enter space-y-5">
      {/* Horizontal sub-navigation bar shown on non-File-Manager views */}
      {subTab !== 'files' && (
        <div className="bg-white dark:bg-[#0F1624] border border-slate-200 dark:border-[#1E293B] rounded-xl p-1.5 flex flex-col lg:flex-row lg:items-center justify-between gap-2">
          <div className="flex items-center gap-1 overflow-x-auto">
            {subTabs.map(({ id, label, icon: Icon }) => {
              const active = subTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setSubTab(id)}
                  className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg transition-all whitespace-nowrap shrink-0 ${
                    active
                      ? 'wl-btn-primary'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-[#182238] hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  {label}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2 px-1 shrink-0">
            <button
              type="button"
              onClick={() => setShowQrModal(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-[#22304A] bg-slate-50 dark:bg-[#141D2F] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#1C2840] whitespace-nowrap shrink-0"
            >
              <QrCode className="w-3.5 h-3.5 text-blue-600 dark:text-[#38BDF8]" />
              Pair QR URI
            </button>
            <button
              type="button"
              onClick={() => setShowManualModal(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-[#22304A] bg-slate-50 dark:bg-[#141D2F] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#1C2840] whitespace-nowrap shrink-0"
            >
              <Link2 className="w-3.5 h-3.5 text-blue-600 dark:text-[#60A5FA]" />
              Manual IP
            </button>
          </div>
        </div>
      )}

      {/* Active Remote Session Banner */}
      {remoteState.status !== 'IDLE' && (
        <section className="bg-white dark:bg-[#141D2F] border border-slate-200 dark:border-[#22304A] rounded-xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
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
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg wl-btn-primary whitespace-nowrap shrink-0"
                >
                  <Monitor className="w-3.5 h-3.5" />
                  Open Remote Control
                </button>
                <button
                  type="button"
                  onClick={() => onOpenViewer(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-[#22304A] text-slate-700 dark:text-slate-200 whitespace-nowrap shrink-0"
                >
                  <Eye className="w-3.5 h-3.5" />
                  View Only
                </button>
                <button
                  type="button"
                  onClick={onDisconnect}
                  className="px-3.5 py-2 text-xs font-medium rounded-lg bg-red-600 text-white hover:bg-red-700 whitespace-nowrap shrink-0"
                >
                  Disconnect
                </button>
              </div>
            </>
          ) : remoteState.status === 'PAIRING_REQUIRED' ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                onSubmitPin(pinPromptInput, trustDuration);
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
                  className="w-32 px-3 py-1.5 text-sm font-mono rounded-lg border border-slate-300 dark:border-[#22304A] bg-slate-50 dark:bg-[#0B1120] text-slate-900 dark:text-white"
                />
                <button
                  type="submit"
                  className="px-4 py-1.5 text-xs font-semibold rounded-lg wl-btn-primary whitespace-nowrap shrink-0"
                >
                  Authenticate
                </button>
                <button
                  type="button"
                  onClick={onDisconnect}
                  className="px-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-[#22304A] whitespace-nowrap shrink-0"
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
                onClick={onDisconnect}
                className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-[#22304A] whitespace-nowrap shrink-0"
              >
                Dismiss
              </button>
            </div>
          )}
        </section>
      )}

      {/* Sub-Tab 1: Devices & Connect (Exact Mockup Composition) */}
      {subTab === 'devices' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            {/* Left Card: Discovered Wi-Fi, Hotspot & LAN Peers */}
            <section className="lg:col-span-7 bg-white dark:bg-[#141D2F] border border-slate-200 dark:border-[#22304A] rounded-xl flex flex-col justify-between overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 dark:border-[#22304A] flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-lg bg-blue-50 dark:bg-[#1B2A4A] text-blue-600 dark:text-[#38BDF8] flex items-center justify-center shrink-0">
                    <Wifi className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                      Discovered Wi-Fi, Hotspot & LAN Peers
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      UDP 47899, mDNS 5353, Subnet Scan & Mobile Bridge
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0 flex-wrap">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-mono rounded-lg bg-slate-100 dark:bg-[#0E1525] border border-slate-200 dark:border-[#22304A] text-slate-700 dark:text-slate-200 tabular-nums">
                    <span
                      className={`w-2 h-2 rounded-full ${
                        discoveredPeers.length > 0 ? 'bg-emerald-500' : 'bg-emerald-500/70'
                      }`}
                    />
                    {discoveredPeers.length} online
                  </span>
                  {onAutoConnectLan && (
                    <button
                      type="button"
                      onClick={() => onAutoConnectLan()}
                      disabled={lanScanning}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg wl-btn-primary disabled:opacity-50 whitespace-nowrap shrink-0"
                    >
                      <Wifi className="w-3.5 h-3.5" />
                      Auto-Connect LAN
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onRescanLan}
                    disabled={lanScanning}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-[#22304A] bg-slate-50 dark:bg-[#1B253B] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#23314D] disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    <Radar
                      className={`w-3.5 h-3.5 text-blue-600 dark:text-[#60A5FA] ${
                        lanScanning ? 'animate-spin' : ''
                      }`}
                    />
                    {lanScanning ? 'Scanning…' : 'Rescan LAN'}
                  </button>
                </div>
              </div>

              {discoveredPeers.length === 0 ? (
                <div className="px-6 py-10 flex-1 flex flex-col items-center justify-center text-center space-y-4">
                  {/* Custom Crisp Laptop + Mobile + Signal SVG Illustration */}
                  <svg
                    width="180"
                    height="108"
                    viewBox="0 0 180 108"
                    fill="none"
                    aria-hidden="true"
                    className="select-none"
                  >
                    <ellipse cx="90" cy="96" rx="74" ry="8" fill="currentColor" className="text-slate-200/70 dark:text-[#0B1120]" />
                    {/* Wi-Fi Waves */}
                    <path d="M77 20C84 13 96 13 103 20" stroke="#38BDF8" strokeWidth="3.5" strokeLinecap="round" />
                    <path d="M82 26C86.5 21.5 93.5 21.5 98 26" stroke="#2B7FFF" strokeWidth="3.5" strokeLinecap="round" />
                    <circle cx="90" cy="31" r="2.2" fill="#38BDF8" />
                    {/* Laptop */}
                    <rect x="36" y="42" width="76" height="44" rx="5" fill="#1E293B" stroke="#475569" strokeWidth="2" />
                    <rect x="42" y="47" width="64" height="34" rx="2" fill="#0F172A" />
                    <path d="M26 88H122L116 94H32L26 88Z" fill="#334155" />
                    {/* Smartphone */}
                    <rect x="122" y="38" width="28" height="52" rx="5" fill="#1E293B" stroke="#475569" strokeWidth="2" />
                    <rect x="126" y="44" width="20" height="40" rx="2" fill="#0F172A" />
                    <rect x="133" y="41" width="6" height="1.5" rx="0.75" fill="#64748B" />
                  </svg>

                  <div className="space-y-1.5 max-w-md">
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">
                      No peers discovered on Wi-Fi, Hotspot, or LAN yet
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                      Open Host Mode on your WiFiLink Android APK (UDP 47899) or open the Mobile Remote tab on your phone on the same Wi-Fi/Hotspot network, then click Rescan LAN.
                    </p>
                  </div>
                </div>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-[#22304A] flex-1">
                  {discoveredPeers.map((peer) => (
                    <div key={peer.peerId} className="p-4 flex items-center justify-between gap-4">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-lg bg-blue-50 dark:bg-[#1B2A4A] flex items-center justify-center shrink-0">
                          {peer.platform === 'DESKTOP' ? (
                            <Laptop className="w-4 h-4 text-blue-600 dark:text-[#60A5FA]" />
                          ) : (
                            <Smartphone className="w-4 h-4 text-blue-600 dark:text-[#60A5FA]" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                            {peer.deviceName}
                          </p>
                          <p className="text-xs font-mono text-slate-500 dark:text-slate-400 truncate">
                            {peer.platform} · {peer.host}:{peer.port} · {peer.discoverySource} ·{' '}
                            {peer.trustStatus === 'TRUSTED_ACTIVE'
                              ? 'Trusted'
                              : preferences.autoApproveSameLan
                              ? 'Same-LAN Auto'
                              : 'Needs PIN'}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          onConnectManual({
                            peerId: peer.peerId,
                            deviceName: peer.deviceName,
                            platform: peer.platform,
                            host: peer.host,
                            port: peer.port,
                            durationKey: preferences.defaultTrustDuration,
                          })
                        }
                        className="px-3.5 py-1.5 text-xs font-semibold rounded-lg wl-btn-primary whitespace-nowrap shrink-0"
                      >
                        Connect
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Right Card: WireProtocol & UDP Packet Log */}
            <section className="lg:col-span-5 bg-white dark:bg-[#141D2F] border border-slate-200 dark:border-[#22304A] rounded-xl flex flex-col justify-between overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 dark:border-[#22304A] flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <Activity className="w-4 h-4 text-blue-600 dark:text-[#38BDF8]" />
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                    WireProtocol & UDP Packet Log
                  </h2>
                </div>
                <span className="px-2 py-0.5 rounded-md text-xs font-mono bg-slate-100 dark:bg-[#0E1525] border border-slate-200 dark:border-[#22304A] text-slate-500 dark:text-slate-300">
                  0x574C
                </span>
              </div>

              <div className="p-4 space-y-2.5 flex-1 max-h-72 overflow-y-auto">
                {protocolLogs.length === 0 ? (
                  <p className="py-12 text-xs text-slate-500 text-center">
                    Host beacon or connect to a peer to inspect live TLS, UDP 47899 & WebSocket packets.
                  </p>
                ) : (
                  protocolLogs.slice(0, 5).map((log) => (
                    <div
                      key={log.id}
                      className="px-3.5 py-2.5 rounded-lg bg-slate-50 dark:bg-[#0E1525] border border-slate-200/70 dark:border-[#1E293B] text-xs font-mono space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-2 min-w-0">
                          <span
                            className={`w-2 h-2 rounded-full shrink-0 ${
                              log.direction === 'IN' ? 'bg-emerald-500' : 'bg-[#2B7FFF]'
                            }`}
                          />
                          <span
                            className={
                              log.direction === 'IN'
                                ? 'text-emerald-600 dark:text-emerald-400 font-semibold truncate'
                                : 'text-blue-600 dark:text-[#60A5FA] font-semibold truncate'
                            }
                          >
                            {log.direction} · {log.channel} · {log.type}
                          </span>
                        </span>
                        <span className="text-slate-400 tabular-nums shrink-0">
                          {formatClockTime(log.timestampMs)}
                        </span>
                      </div>
                      <p className="text-slate-500 dark:text-slate-400 truncate pl-4">
                        {log.summary}
                      </p>
                    </div>
                  ))
                )}
              </div>

              <div className="px-4 py-3 border-t border-slate-200/70 dark:border-[#1E293B] flex justify-end">
                <button
                  type="button"
                  onClick={() => setShowFullLogsModal(true)}
                  className="inline-flex items-center gap-2 px-3.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-[#22304A] bg-slate-50 dark:bg-[#1B253B] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#23314D] whitespace-nowrap shrink-0"
                >
                  <FileText className="w-3.5 h-3.5 text-slate-400" />
                  View Full Logs ({protocolLogs.length})
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </section>
          </div>

          {/* Bottom Readiness & Quick Access Strip matching design */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            <section className="lg:col-span-8 bg-white dark:bg-[#141D2F] border border-slate-200 dark:border-[#22304A] rounded-xl px-6 py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-4 min-w-0">
                <div className="w-12 h-12 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-500 flex items-center justify-center shrink-0">
                  <Check className="w-6 h-6" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    {isRemoteConnected
                      ? 'Encrypted Session Active'
                      : hostDiscoverable
                      ? `WiFiLink Ready on Port ${hostPort || 49152}`
                      : 'WiFiLink Ready!'}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Connect your devices on Wi-Fi, Hotspot, or LAN and enjoy seamless remote access.
                  </p>
                </div>
              </div>

              {/* Clean Multi-Device Silhouette SVG */}
              <svg
                width="136"
                height="58"
                viewBox="0 0 136 58"
                fill="none"
                aria-hidden="true"
                className="shrink-0 self-end sm:self-center select-none"
              >
                <rect x="6" y="14" width="52" height="32" rx="3" fill="#1E293B" stroke="#475569" strokeWidth="1.5" />
                <rect x="10" y="18" width="44" height="24" rx="1.5" fill="#0F172A" />
                <path d="M2 48H62L59 52H5L2 48Z" fill="#334155" />
                <rect x="68" y="8" width="34" height="44" rx="4" fill="#1E293B" stroke="#475569" strokeWidth="1.5" />
                <rect x="72" y="12" width="26" height="36" rx="1.5" fill="#0F172A" />
                <rect x="108" y="18" width="20" height="34" rx="3.5" fill="#1E293B" stroke="#475569" strokeWidth="1.5" />
                <rect x="111" y="22" width="14" height="26" rx="1.5" fill="#0F172A" />
              </svg>
            </section>

            <section className="lg:col-span-4 bg-white dark:bg-[#141D2F] border border-slate-200 dark:border-[#22304A] rounded-xl px-5 py-5 flex items-center justify-between gap-4">
              <div className="space-y-2.5 min-w-0">
                <div className="flex items-center gap-2">
                  <Crown className="w-4 h-4 text-amber-500 shrink-0" />
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                    Anytime Mobile Link
                  </h3>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Zero-PIN pairing & Host Mode QR
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={onOpenMobileBridge}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg wl-btn-primary whitespace-nowrap shrink-0"
                  >
                    Mobile Control
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={onOpenHostMode}
                    className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-[#22304A] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#1B253B] whitespace-nowrap shrink-0"
                  >
                    Host QR
                  </button>
                </div>
              </div>
            </section>
          </div>
        </div>
      )}

      {/* Sub-Tab 2: Dual-Pane Bidirectional File Manager matching attached UI */}
      {subTab === 'files' && (
        <div className="space-y-4">
          {/* Top Action Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setFileSource('local')}
                className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-xl transition-all whitespace-nowrap shrink-0 ${
                  fileSource === 'local'
                    ? 'wl-btn-primary'
                    : 'bg-white dark:bg-[#141D2F] border border-slate-200 dark:border-[#22304A] text-slate-700 dark:text-slate-200'
                }`}
              >
                <Monitor className="w-3.5 h-3.5" />
                Desktop Shared
              </button>

              <button
                type="button"
                onClick={() => {
                  setFileSource('remote');
                  if (isRemoteConnected) {
                    onRefreshRemoteFiles(remotePath);
                  } else {
                    setShowManualModal(true);
                  }
                }}
                className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-xl border transition-all whitespace-nowrap shrink-0 ${
                  fileSource === 'remote' && isRemoteConnected
                    ? 'wl-btn-primary border-transparent'
                    : 'bg-white dark:bg-[#141D2F] border-slate-200 dark:border-[#22304A] text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-[#1B263B]'
                }`}
              >
                <MonitorSmartphone className="w-3.5 h-3.5" />
                {isRemoteConnected && remoteState.status === 'CONNECTED'
                  ? `Remote (${remoteState.metrics.peerName})`
                  : 'Remote Device (Disconnected)'}
              </button>

              <button
                type="button"
                onClick={() => setShowFolderComposer((v) => !v)}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-xl bg-white dark:bg-[#141D2F] border border-slate-200 dark:border-[#22304A] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#1B263B] whitespace-nowrap shrink-0"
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
              <span className="truncate max-w-[240px]">
                ~/.wifilink/shared/{localPath}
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
                  className="px-2 py-1 text-[11px] font-sans font-medium rounded-md border border-slate-200 dark:border-[#22304A] text-blue-600 dark:text-[#60A5FA] hover:bg-slate-50 dark:hover:bg-[#1B263B] whitespace-nowrap shrink-0"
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
                className="p-2 rounded-lg border border-slate-200 dark:border-[#22304A] bg-white dark:bg-[#141D2F] text-slate-500 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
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
              className="bg-white dark:bg-[#141D2F] border border-slate-200 dark:border-[#22304A] rounded-xl p-3 flex flex-wrap items-center gap-2"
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
                className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-[#22304A] text-slate-500 hover:text-slate-900 dark:hover:text-white whitespace-nowrap shrink-0"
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
          <div className="grid grid-cols-1 xl:grid-cols-[1fr_auto_1fr] gap-3 items-stretch">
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
              className={`bg-white dark:bg-[#141D2F] border rounded-xl flex flex-col overflow-hidden transition-all ${
                isDragOverLocal
                  ? 'border-[#2B7FFF] ring-2 ring-[#2B7FFF]/40'
                  : fileSource === 'local'
                  ? 'border-slate-300 dark:border-[#2B3D5E]'
                  : 'border-slate-200 dark:border-[#22304A]'
              }`}
            >
              {/* Pane Header */}
              <div className="px-4 py-3.5 border-b border-slate-200 dark:border-[#22304A] flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <Monitor className="w-5 h-5 text-slate-500 dark:text-slate-300 shrink-0" />
                  <div className="min-w-0">
                    <h2 className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                      Desktop Internal Storage
                    </h2>
                    <p className="text-xs font-mono text-slate-500 dark:text-slate-400 truncate">
                      ~/.wifilink/shared/{localPath}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onRefreshFiles(localPath)}
                    className="p-2 rounded-lg text-slate-500 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#1B263B]"
                    aria-label="Refresh desktop storage"
                  >
                    <RefreshCw className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowNoteModal(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 hover:opacity-90 whitespace-nowrap shrink-0"
                  >
                    <FilePlus2 className="w-3.5 h-3.5" />
                    Save Note
                  </button>
                </div>
              </div>

              {/* Search, Filter & View Controls */}
              <div className="p-3 border-b border-slate-200/70 dark:border-[#1E293B] flex items-center gap-2">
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
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs rounded-lg border whitespace-nowrap shrink-0 ${
                    localFilter !== 'all'
                      ? 'border-[#2B7FFF] bg-blue-50 dark:bg-[#1B2A4A] text-blue-600 dark:text-[#60A5FA]'
                      : 'border-slate-200 dark:border-[#22304A] bg-slate-50 dark:bg-[#0E1525] text-slate-500 dark:text-slate-300'
                  }`}
                >
                  <Filter className="w-3.5 h-3.5" />
                  {localFilter !== 'all' && <span className="capitalize">{localFilter}</span>}
                </button>
                <button
                  type="button"
                  onClick={() => setLocalViewMode((m) => (m === 'list' ? 'grid' : 'list'))}
                  aria-label="Toggle desktop view mode"
                  className="p-1.5 rounded-lg border border-slate-200 dark:border-[#22304A] bg-slate-50 dark:bg-[#0E1525] text-slate-500 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                >
                  {localViewMode === 'list' ? (
                    <LayoutGrid className="w-3.5 h-3.5" />
                  ) : (
                    <List className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>

              {/* File List or Grid */}
              <div className="flex-1 min-h-[300px] overflow-x-auto">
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
              <div className="px-4 py-2.5 border-t border-slate-200 dark:border-[#22304A] bg-slate-50/40 dark:bg-[#0E1525]/40 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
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
            <div className="flex xl:flex-col items-center justify-center py-1">
              <div className="hidden xl:block w-px flex-1 bg-slate-200 dark:bg-[#22304A]" />
              <button
                type="button"
                onClick={handleBidirectionalTransfer}
                title="Transfer selected files between Desktop & Remote Device"
                aria-label="Bidirectional file transfer"
                className="my-2 w-10 h-10 rounded-full bg-white dark:bg-[#1B263B] border border-slate-200 dark:border-[#2E4266] hover:border-[#2B7FFF] text-slate-600 dark:text-slate-200 hover:text-[#2B7FFF] flex items-center justify-center shadow-sm transition-colors shrink-0"
              >
                <ArrowLeftRight className="w-4 h-4" />
              </button>
              <div className="hidden xl:block w-px flex-1 bg-slate-200 dark:bg-[#22304A]" />
            </div>

            {/* RIGHT PANE: Remote Device Internal Storage */}
            <section
              className={`bg-white dark:bg-[#141D2F] border rounded-xl flex flex-col overflow-hidden ${
                fileSource === 'remote'
                  ? 'border-slate-300 dark:border-[#2B3D5E]'
                  : 'border-slate-200 dark:border-[#22304A]'
              }`}
            >
              {/* Pane Header */}
              <div className="px-4 py-3.5 border-b border-slate-200 dark:border-[#22304A] flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <Smartphone className="w-5 h-5 text-slate-500 dark:text-slate-300 shrink-0" />
                  <div className="min-w-0">
                    <h2 className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                      Remote Device Internal Storage
                    </h2>
                    <p className="text-xs font-mono text-slate-500 dark:text-slate-400 truncate">
                      {isRemoteConnected && remoteState.status === 'CONNECTED'
                        ? `/storage/emulated/0${remotePath ? `/${remotePath}` : ''}`
                        : '/storage/emulated/0'}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {isRemoteConnected && (
                    <button
                      type="button"
                      onClick={() => setShowRemoteFolderComposer((v) => !v)}
                      className="p-2 rounded-lg text-slate-500 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#1B263B]"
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
                      else setShowManualModal(true);
                    }}
                    className="p-2 rounded-lg text-slate-500 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#1B263B]"
                    aria-label="Refresh remote device storage"
                  >
                    <RefreshCw className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowNoteModal(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 hover:opacity-90 whitespace-nowrap shrink-0"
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
                  className="px-3 py-2 border-b border-slate-200 dark:border-[#22304A] bg-slate-50 dark:bg-[#0E1525] flex items-center gap-2"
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
                    className="px-2 py-1 text-xs text-slate-400 hover:text-slate-700 dark:hover:text-white"
                  >
                    Cancel
                  </button>
                </form>
              )}

              {/* Search, Filter & View Controls */}
              <div className="p-3 border-b border-slate-200/70 dark:border-[#1E293B] flex items-center gap-2">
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
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs rounded-lg border whitespace-nowrap shrink-0 ${
                    remoteFilter !== 'all'
                      ? 'border-[#2B7FFF] bg-blue-50 dark:bg-[#1B2A4A] text-blue-600 dark:text-[#60A5FA]'
                      : 'border-slate-200 dark:border-[#22304A] bg-slate-50 dark:bg-[#0E1525] text-slate-500 dark:text-slate-300'
                  }`}
                >
                  <Filter className="w-3.5 h-3.5" />
                  {remoteFilter !== 'all' && <span className="capitalize">{remoteFilter}</span>}
                </button>
                <button
                  type="button"
                  onClick={() => setRemoteViewMode((m) => (m === 'list' ? 'grid' : 'list'))}
                  aria-label="Toggle remote view mode"
                  className="p-1.5 rounded-lg border border-slate-200 dark:border-[#22304A] bg-slate-50 dark:bg-[#0E1525] text-slate-500 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                >
                  {remoteViewMode === 'list' ? (
                    <LayoutGrid className="w-3.5 h-3.5" />
                  ) : (
                    <List className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>

              {/* Remote File Table / Empty Standby State */}
              <div className="flex-1 min-h-[300px] overflow-x-auto">
                {!isRemoteConnected ? (
                  <div className="flex flex-col h-full">
                    <div className="border-b border-slate-200 dark:border-[#22304A] bg-slate-50/60 dark:bg-[#0E1525]/60 px-4 py-2.5 grid grid-cols-12 text-xs font-medium text-slate-500 dark:text-slate-400">
                      <span className="col-span-6">Name</span>
                      <span className="col-span-2">Size</span>
                      <span className="col-span-4">Modified</span>
                    </div>
                    <div className="flex-1 py-12 px-6 flex flex-col items-center justify-center text-center space-y-3">
                      <div className="w-11 h-11 rounded-xl bg-blue-50 dark:bg-[#1B2A4A] text-blue-600 dark:text-[#38BDF8] flex items-center justify-center">
                        <Smartphone className="w-5 h-5" />
                      </div>
                      <div className="space-y-1 max-w-xs">
                        <p className="text-sm font-semibold text-slate-900 dark:text-white">
                          No remote device connected
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          Connect a WiFiLink Android APK or LAN peer to browse /storage/emulated/0 and transfer files bidirectionally.
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setSubTab('devices')}
                          className="px-3.5 py-1.5 text-xs font-semibold rounded-lg wl-btn-primary whitespace-nowrap shrink-0"
                        >
                          Discover Peers
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowManualModal(true)}
                          className="px-3.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-[#22304A] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#1B263B] whitespace-nowrap shrink-0"
                        >
                          Manual IP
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
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-[#22304A]"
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
              <div className="px-4 py-2.5 border-t border-slate-200 dark:border-[#22304A] bg-slate-50/40 dark:bg-[#0E1525]/40 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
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
                    className="text-blue-600 dark:text-[#60A5FA] hover:underline font-sans"
                  >
                    Up One Level
                  </button>
                )}
              </div>
            </section>
          </div>
        </div>
      )}

      {/* Sub-Tab 3: Real-Time Audio & WAV Recorder Studio */}
      {subTab === 'audio' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <section className="lg:col-span-5 bg-white dark:bg-[#141D2F] border border-slate-200 dark:border-[#22304A] rounded-xl p-5 space-y-5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Headphones className="w-4 h-4 text-blue-600 dark:text-[#38BDF8]" />
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Remote Device Audio Stream
                </h2>
              </div>
              <span className="font-mono text-xs text-slate-400 tabular-nums">
                {audioState.sampleRateHz} Hz
              </span>
            </div>

            <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#0E1525] border border-slate-200 dark:border-[#1E293B] space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-500 dark:text-slate-400">Bridge Status</span>
                <span
                  className={
                    audioState.enabled
                      ? 'font-semibold text-emerald-600 dark:text-emerald-400'
                      : 'text-slate-500'
                  }
                >
                  {isRemoteConnected
                    ? audioState.enabled
                      ? `Streaming (${audioState.source === 'MICROPHONE' ? 'Mic' : 'Device Audio'})`
                      : 'Standby'
                    : 'Connect a peer to stream remote audio'}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                {(['DEVICE_PLAYBACK', 'MICROPHONE'] as AudioSourceMode[]).map((src) => (
                  <button
                    key={src}
                    type="button"
                    disabled={!isRemoteConnected}
                    onClick={() => onToggleRemoteAudio(audioState.enabled, src)}
                    className={`px-3 py-2 text-xs font-medium rounded-lg border transition-colors disabled:opacity-40 whitespace-nowrap shrink-0 ${
                      audioState.source === src
                        ? 'border-blue-500 bg-blue-50 dark:bg-[#1B2A4A] text-blue-700 dark:text-[#60A5FA]'
                        : 'border-slate-200 dark:border-[#22304A] text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {src === 'DEVICE_PLAYBACK' ? 'Device Playback' : 'Remote Mic'}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  disabled={!isRemoteConnected}
                  onClick={() => onToggleRemoteAudio(!audioState.enabled, audioState.source)}
                  className={`flex-1 py-2 px-3 text-xs font-semibold rounded-lg disabled:opacity-40 whitespace-nowrap shrink-0 ${
                    audioState.enabled
                      ? 'bg-red-600 text-white hover:bg-red-700'
                      : 'wl-btn-primary'
                  }`}
                >
                  {audioState.enabled ? 'Stop Remote Audio' : 'Listen to Remote Audio'}
                </button>
                <button
                  type="button"
                  onClick={() => onSetAudioMuted(!audioState.muted)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-[#22304A] whitespace-nowrap shrink-0"
                >
                  {audioState.muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                  {audioState.muted ? 'Muted' : 'Mute'}
                </button>
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Remote Volume Hardware Keys
              </p>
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
                    className="py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-[#22304A] hover:bg-slate-50 dark:hover:bg-[#1B263B] whitespace-nowrap shrink-0"
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </section>

          <section className="lg:col-span-7 bg-white dark:bg-[#141D2F] border border-slate-200 dark:border-[#22304A] rounded-xl p-5 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Desktop Audio Recorder & Archive
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Capture clips directly to ~/.wifilink/recordings for playback and mobile sharing
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={onRefreshRecordings}
                  className="p-2 rounded-lg border border-slate-200 dark:border-[#22304A] text-slate-500 hover:text-slate-900 dark:hover:text-white"
                  aria-label="Refresh recordings"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                </button>
                {isRecording ? (
                  <button
                    type="button"
                    onClick={stopDesktopRecording}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-red-600 text-white hover:bg-red-700 whitespace-nowrap shrink-0"
                  >
                    <Square className="w-3.5 h-3.5" />
                    Stop ({Math.floor(recordSeconds / 60)}:{String(recordSeconds % 60).padStart(2, '0')})
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={startDesktopRecording}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg wl-btn-primary whitespace-nowrap shrink-0"
                  >
                    <Mic className="w-3.5 h-3.5" />
                    Record Audio Clip
                  </button>
                )}
              </div>
            </div>

            {isRecording && (
              <div className="space-y-1.5">
                <div className="flex justify-between text-xs font-mono text-slate-500">
                  <span>Input Level</span>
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
              <p className="text-xs text-red-600 dark:text-red-400">{recordError}</p>
            )}

            {recordings.length === 0 ? (
              <p className="py-8 text-center text-xs text-slate-500">
                No audio recordings saved yet. Click Record Audio Clip above to save a new recording.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-[#22304A] max-h-80 overflow-y-auto">
                {recordings.map((rec) => (
                  <div key={rec.name} className="py-3 space-y-2">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-mono font-medium text-slate-900 dark:text-white truncate">
                        {rec.name}
                      </span>
                      <div className="flex items-center gap-3 shrink-0">
                        <span className="font-mono text-slate-400 tabular-nums">
                          {formatBytes(rec.sizeBytes)}
                        </span>
                        <a
                          href={`/api/audio/recordings/${encodeURIComponent(rec.name)}`}
                          download={rec.name}
                          className="text-blue-600 dark:text-[#60A5FA] hover:underline"
                        >
                          Save
                        </a>
                        <button
                          type="button"
                          onClick={() => onDeleteRecording(rec.name)}
                          className="text-slate-400 hover:text-red-500"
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
          </section>
        </div>
      )}

      {/* Sub-Tab 4: Apps, Screen Time & Device Settings */}
      {subTab === 'controls' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <section className="lg:col-span-6 bg-white dark:bg-[#141D2F] border border-slate-200 dark:border-[#22304A] rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <AppWindow className="w-4 h-4 text-blue-600 dark:text-[#38BDF8]" />
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  App Management & System Keys
                </h2>
              </div>
              {remoteState.status === 'CONNECTED' && remoteState.metrics.activeAppName && (
                <span className="text-xs font-mono text-emerald-600 dark:text-emerald-400">
                  Foreground: {remoteState.metrics.activeAppName}
                </span>
              )}
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={appFilter}
                onChange={(e) => setAppFilter(e.target.value)}
                placeholder="Search app name or package ID..."
                className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-[#22304A] bg-slate-50 dark:bg-[#0B1120]"
              />
            </div>

            <div className="divide-y divide-slate-100 dark:divide-[#22304A] max-h-72 overflow-y-auto">
              {filteredApps.map((app) => (
                <div key={app.packageName} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                      {app.appName}
                    </p>
                    <p className="text-xs font-mono text-slate-500 truncate">
                      {app.packageName} · {app.dailyMinutesUsed}m today
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        onSendControl({ type: 'launch_app_request', packageName: app.packageName })
                      }
                      className="px-2.5 py-1 text-xs font-medium rounded border border-slate-200 dark:border-[#22304A] whitespace-nowrap shrink-0"
                    >
                      Launch
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleBlockedPkg(app.packageName)}
                      className={`px-2.5 py-1 text-xs font-medium rounded whitespace-nowrap shrink-0 ${
                        blockedPkgs.includes(app.packageName)
                          ? 'bg-red-600 text-white'
                          : 'border border-slate-200 dark:border-[#22304A] text-slate-500'
                      }`}
                    >
                      {blockedPkgs.includes(app.packageName) ? 'Blocked' : 'Block'}
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className="pt-3 border-t border-slate-100 dark:border-[#22304A] flex flex-wrap gap-2">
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
                  className="px-2.5 py-1.5 text-xs font-mono rounded-lg border border-slate-200 dark:border-[#22304A] hover:bg-slate-50 dark:hover:bg-[#1B263B] whitespace-nowrap shrink-0"
                >
                  {action}
                </button>
              ))}
            </div>
          </section>

          <section className="lg:col-span-6 space-y-6">
            <div className="bg-white dark:bg-[#141D2F] border border-slate-200 dark:border-[#22304A] rounded-xl p-5 space-y-4">
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-blue-600 dark:text-[#38BDF8]" />
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Screen Time Policy
                </h2>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="space-y-1 text-xs">
                  <span className="text-slate-500 dark:text-slate-400">Daily Limit (Minutes)</span>
                  <input
                    type="number"
                    min={15}
                    max={720}
                    value={dailyLimit}
                    onChange={(e) => setDailyLimit(Number(e.target.value))}
                    className="w-full px-3 py-1.5 text-sm font-mono rounded-lg border border-slate-200 dark:border-[#22304A] bg-slate-50 dark:bg-[#0B1120]"
                  />
                </label>

                <label className="flex items-center justify-between p-3 rounded-lg border border-slate-200 dark:border-[#22304A] text-xs">
                  <span className="font-medium">Downtime Enforcement</span>
                  <input
                    type="checkbox"
                    checked={downtime}
                    onChange={(e) => setDowntime(e.target.checked)}
                    className="w-4 h-4 accent-blue-600"
                  />
                </label>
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
                className="px-4 py-2 text-xs font-semibold rounded-lg wl-btn-primary whitespace-nowrap shrink-0"
              >
                Save & Push Policy
              </button>
            </div>

            <div className="bg-white dark:bg-[#141D2F] border border-slate-200 dark:border-[#22304A] rounded-xl p-5 space-y-4">
              <div className="flex items-center gap-2">
                <Settings className="w-4 h-4 text-blue-600 dark:text-[#38BDF8]" />
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Device, Stream & Auto-Connect Settings
                </h2>
              </div>

              <div className="space-y-3 text-xs">
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={deviceNameDraft}
                    onChange={(e) => setDeviceNameDraft(e.target.value)}
                    className="flex-1 px-3 py-1.5 text-sm rounded-lg border border-slate-200 dark:border-[#22304A] bg-slate-50 dark:bg-[#0B1120]"
                  />
                  <button
                    type="button"
                    onClick={() => onUpdatePreferences({ deviceName: deviceNameDraft })}
                    className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-[#22304A] whitespace-nowrap shrink-0"
                  >
                    Rename
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="space-y-1">
                    <span className="text-slate-500">Default Trust Window</span>
                    <select
                      value={preferences.defaultTrustDuration}
                      onChange={(e) =>
                        onUpdatePreferences({
                          defaultTrustDuration: e.target.value as TrustDurationKey,
                        })
                      }
                      className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-[#22304A] bg-slate-50 dark:bg-[#0B1120]"
                    >
                      <option value="ONE_HOUR">1 Hour</option>
                      <option value="TWENTY_FOUR_HOURS">24 Hours</option>
                      <option value="SEVEN_DAYS">7 Days</option>
                      <option value="UNTIL_REVOKED">Infinite (Until Revoked)</option>
                    </select>
                  </label>

                  <label className="space-y-1">
                    <span className="text-slate-500">Stream Quality Preset</span>
                    <select
                      value={preferences.streamQualityPreset}
                      onChange={(e) =>
                        onUpdatePreferences({
                          streamQualityPreset: e.target.value as StreamQualityPreset,
                        })
                      }
                      className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-[#22304A] bg-slate-50 dark:bg-[#0B1120]"
                    >
                      <option value="AUTO_ADAPTIVE">Auto Adaptive</option>
                      <option value="LOW_LATENCY_720P">Low Latency (720p)</option>
                      <option value="CRISP_1080P">Crisp Detail (1080p)</option>
                    </select>
                  </label>

                  <label className="space-y-1">
                    <span className="text-slate-500">Default Touch Mode</span>
                    <select
                      value={preferences.defaultTouchMode}
                      onChange={(e) =>
                        onUpdatePreferences({
                          defaultTouchMode: e.target.value as TouchControlMode,
                        })
                      }
                      className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-[#22304A] bg-slate-50 dark:bg-[#0B1120]"
                    >
                      <option value="DIRECT_TOUCH">Direct Touch</option>
                      <option value="TRACKPAD_CURSOR">Trackpad</option>
                    </select>
                  </label>

                  <label className="flex items-center justify-between p-2.5 rounded-lg border border-slate-200 dark:border-[#22304A] self-end">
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

                  <label className="flex items-center justify-between p-2.5 rounded-lg border border-slate-200 dark:border-[#22304A]">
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

                  <label className="flex items-center justify-between p-2.5 rounded-lg border border-slate-200 dark:border-[#22304A]">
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
      )}

      {/* Sub-Tab 5: Trusted Devices & Connection History */}
      {subTab === 'trusted' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <section className="lg:col-span-6 bg-white dark:bg-[#141D2F] border border-slate-200 dark:border-[#22304A] rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-[#22304A] flex items-center gap-2">
              <Shield className="w-4 h-4 text-blue-600 dark:text-[#38BDF8]" />
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Trusted Devices ({trustedPeers.length})
              </h2>
            </div>
            {trustedPeers.length === 0 ? (
              <p className="p-8 text-center text-xs text-slate-500">
                No trusted peers saved yet. Pairing with a peer stores its ECDSA fingerprint here.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-[#22304A]">
                {trustedPeers.map((peer) => {
                  const expired = peer.expiresAtMs !== null && Date.now() >= peer.expiresAtMs;
                  const statusText = peer.isRevoked
                    ? 'Revoked'
                    : expired
                    ? 'Expired'
                    : 'Trusted Active';
                  return (
                    <div key={peer.peerId} className="p-4 space-y-2">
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
                            className="px-2.5 py-1 text-xs rounded border border-slate-200 dark:border-[#22304A] text-amber-600 whitespace-nowrap shrink-0"
                          >
                            Revoke
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteTrustedPeer(peer.peerId)}
                            className="p-1 text-slate-400 hover:text-red-500"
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
                          className="px-2 py-1 rounded border border-slate-200 dark:border-[#22304A] bg-slate-50 dark:bg-[#0B1120]"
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
          </section>

          <section className="lg:col-span-6 bg-white dark:bg-[#141D2F] border border-slate-200 dark:border-[#22304A] rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-[#22304A] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <History className="w-4 h-4 text-slate-500" />
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Connection History ({connectionHistory.length})
                </h2>
              </div>
              {connectionHistory.length > 0 && (
                <button
                  type="button"
                  onClick={onClearConnectionHistory}
                  className="text-xs text-slate-500 hover:text-red-500 whitespace-nowrap shrink-0"
                >
                  Clear
                </button>
              )}
            </div>
            {connectionHistory.length === 0 ? (
              <p className="p-8 text-center text-xs text-slate-500">
                Completed Host & Controller sessions will appear here.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-[#22304A] max-h-96 overflow-y-auto">
                {connectionHistory.map((item) => (
                  <div key={item.id} className="p-4 flex items-center justify-between gap-3 text-xs">
                    <div className="min-w-0">
                      <p className="font-medium text-slate-900 dark:text-white truncate">
                        {item.peerName} · {item.sessionRole}
                      </p>
                      <p className="text-slate-500 font-mono">
                        {item.host}:{item.port} · {item.outcome}
                      </p>
                    </div>
                    <span className="font-mono text-slate-400 tabular-nums shrink-0">
                      {formatClockTime(item.startedAtMs)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* Full Packet Logs Modal with Filter, Search, Export & Clear */}
      {showFullLogsModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/75 flex items-center justify-center p-4"
          onClick={() => setShowFullLogsModal(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl bg-white dark:bg-[#141D2F] border border-slate-200 dark:border-[#22304A] rounded-xl overflow-hidden"
          >
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-[#22304A] flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Activity className="w-4 h-4 text-blue-600 dark:text-[#38BDF8]" />
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Full WireProtocol & UDP 47899 Packet Stream (0x574C)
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
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs rounded-lg border border-slate-200 dark:border-[#22304A] text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-[#1B263B] disabled:opacity-40"
                >
                  <Download className="w-3.5 h-3.5" />
                  Export JSON
                </button>
                <button
                  type="button"
                  onClick={onClearProtocolLogs}
                  disabled={protocolLogs.length === 0}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs rounded-lg border border-slate-200 dark:border-[#22304A] text-red-600 dark:text-red-400 hover:bg-red-500/10 disabled:opacity-40"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Clear
                </button>
                <button type="button" onClick={() => setShowFullLogsModal(false)}>
                  <X className="w-4 h-4 text-slate-400" />
                </button>
              </div>
            </div>

            <div className="px-4 py-2.5 border-b border-slate-200/70 dark:border-[#1E293B] flex flex-wrap items-center gap-2 bg-slate-50/50 dark:bg-[#0E1525]/50">
              <div className="flex items-center gap-1">
                {(['ALL', 'TLS_WIRE', 'WS_RELAY', 'UDP_LAN'] as const).map((ch) => (
                  <button
                    key={ch}
                    type="button"
                    onClick={() => setLogChannelFilter(ch)}
                    className={`px-2.5 py-1 text-[11px] font-mono rounded-md ${
                      logChannelFilter === ch
                        ? 'wl-btn-primary'
                        : 'text-slate-500 dark:text-slate-400 hover:bg-slate-200/60 dark:hover:bg-[#1B263B]'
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
                className="flex-1 min-w-[160px] px-2.5 py-1 text-xs rounded-lg border border-slate-200 dark:border-[#22304A] bg-white dark:bg-[#0B1120] text-slate-900 dark:text-white"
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

      {/* Manual Connect Modal matching reference UI */}
      {showManualModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setShowManualModal(false)}
        >
          <form
            onSubmit={handleManualSubmit}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white dark:bg-[#141D2F] border border-slate-200 dark:border-[#22304A] rounded-2xl shadow-2xl p-6 space-y-4"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Link2 className="w-5 h-5 text-blue-600 dark:text-[#38BDF8]" />
                <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                  Manual LAN Connect
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowManualModal(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#1B253B]"
                aria-label="Close Manual LAN Connect"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <label className="col-span-2 space-y-1.5 text-xs">
                <span className="text-slate-500 dark:text-slate-400 font-medium">
                  Device IP / Host
                </span>
                <input
                  type="text"
                  value={manualHost}
                  onChange={(e) => {
                    setManualHost(e.target.value);
                    setManualProbeResult(null);
                  }}
                  placeholder="192.168.1.1"
                  required
                  className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-200 dark:border-[#22304A] bg-slate-50 dark:bg-[#0B1120] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#2B7FFF]"
                />
              </label>
              <label className="space-y-1.5 text-xs">
                <span className="text-slate-500 dark:text-slate-400 font-medium">Port</span>
                <input
                  type="number"
                  value={manualPort}
                  onChange={(e) => {
                    setManualPort(e.target.value);
                    setManualProbeResult(null);
                  }}
                  required
                  className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-200 dark:border-[#22304A] bg-slate-50 dark:bg-[#0B1120] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#2B7FFF]"
                />
              </label>
            </div>

            <div className="flex items-center justify-between gap-3 text-xs">
              <button
                type="button"
                disabled={probingManual || !manualHost.trim()}
                onClick={async () => {
                  setProbingManual(true);
                  try {
                    const res = await onProbePeer(manualHost.trim(), Number(manualPort) || 49152);
                    setManualProbeResult(res);
                  } finally {
                    setProbingManual(false);
                  }
                }}
                className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-[#22304A] bg-slate-50 dark:bg-[#0E1525] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#1B263B] disabled:opacity-40 whitespace-nowrap shrink-0"
              >
                <Activity className="w-3.5 h-3.5 text-blue-600 dark:text-[#38BDF8]" />
                {probingManual ? 'Probing Port…' : 'Test Reachability'}
              </button>

              {manualProbeResult && (
                <span
                  className={`inline-flex items-center gap-1.5 font-medium truncate ${
                    manualProbeResult.reachable
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-red-500 dark:text-red-400'
                  }`}
                >
                  {manualProbeResult.reachable ? (
                    <>
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>Device is reachable · {manualProbeResult.rttMs ?? 0} ms</span>
                    </>
                  ) : (
                    <>
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span className="truncate">{manualProbeResult.error || 'Unreachable'}</span>
                    </>
                  )}
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1.5 text-xs">
                <span className="text-slate-500 dark:text-slate-400 font-medium">
                  6-Digit PIN (Optional)
                </span>
                <input
                  type="text"
                  value={manualPin}
                  onChange={(e) => setManualPin(e.target.value)}
                  maxLength={6}
                  placeholder="If untrusted"
                  className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-200 dark:border-[#22304A] bg-slate-50 dark:bg-[#0B1120] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#2B7FFF]"
                />
              </label>
              <label className="space-y-1.5 text-xs">
                <span className="text-slate-500 dark:text-slate-400 font-medium">
                  Trust Duration
                </span>
                <select
                  value={trustDuration}
                  onChange={(e) => setTrustDuration(e.target.value as TrustDurationKey)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-[#22304A] bg-slate-50 dark:bg-[#0B1120] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#2B7FFF]"
                >
                  <option value="ONE_HOUR">1 Hour</option>
                  <option value="TWENTY_FOUR_HOURS">24 Hours</option>
                  <option value="SEVEN_DAYS">7 Days</option>
                  <option value="UNTIL_REVOKED">Until Revoked</option>
                </select>
              </label>
            </div>

            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 text-sm font-semibold rounded-xl wl-btn-primary"
            >
              <Link2 className="w-4 h-4" />
              Connect via TLS WiFiProtocol
            </button>

            <div className="flex items-center gap-3">
              <div className="flex-1 h-px bg-slate-200 dark:bg-[#22304A]" />
              <span className="text-xs text-slate-400">or</span>
              <div className="flex-1 h-px bg-slate-200 dark:bg-[#22304A]" />
            </div>

            <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span className="flex items-center gap-2 min-w-0">
                <Info className="w-4 h-4 text-slate-400 shrink-0" />
                <span>Make sure both devices are on the same Wi-Fi, Hotspot, or LAN.</span>
              </span>
              {onAutoConnectLan && (
                <button
                  type="button"
                  onClick={() => {
                    setShowManualModal(false);
                    onAutoConnectLan();
                  }}
                  className="text-xs font-semibold text-blue-600 dark:text-[#60A5FA] hover:underline whitespace-nowrap shrink-0"
                >
                  Auto-Connect
                </button>
              )}
            </div>
          </form>
        </div>
      )}

      {/* QR URI Paste Modal */}
      {showQrModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/70 flex items-center justify-center p-4"
          onClick={() => setShowQrModal(false)}
        >
          <form
            onSubmit={handleQrSubmit}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white dark:bg-[#141D2F] border border-slate-200 dark:border-[#22304A] rounded-xl p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                Pair via wifilink://pair URI
              </h3>
              <button type="button" onClick={() => setShowQrModal(false)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
            <textarea
              rows={3}
              value={qrUriInput}
              onChange={(e) => setQrUriInput(e.target.value)}
              placeholder="wifilink://pair?id=...&name=...&host=...&port=49152&fp=...&pin=..."
              required
              className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-[#22304A] bg-slate-50 dark:bg-[#0B1120]"
            />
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
                className="px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-[#22304A] text-slate-600 dark:text-slate-300"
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
            className="w-full max-w-2xl bg-white dark:bg-[#141D2F] border border-slate-200 dark:border-[#22304A] rounded-xl overflow-hidden"
          >
            <div className="px-4 py-3 border-b border-slate-200 dark:border-[#22304A] flex items-center justify-between">
              <span className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                {activePreview.fileName}
              </span>
              <button type="button" onClick={dismissActivePreview}>
                <X className="w-4 h-4 text-slate-400" />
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
            className="w-full max-w-sm bg-white dark:bg-[#141D2F] border border-slate-200 dark:border-[#22304A] rounded-xl p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Pencil className="w-4 h-4 text-blue-600 dark:text-[#38BDF8]" />
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Rename {renameTarget.scope === 'remote' ? 'Remote' : 'Desktop'} Item
                </h3>
              </div>
              <button type="button" onClick={() => setRenameTarget(null)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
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
                className="px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-[#22304A] text-slate-500"
              >
                Cancel
              </button>
              <button type="submit" className="px-4 py-1.5 text-xs font-semibold rounded-lg wl-btn-primary">
                Save Name
              </button>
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
  if (ext === 'pdf') {
    return <FileText className="w-4 h-4 text-rose-400 shrink-0" />;
  }
  if (['zip', 'tar', 'gz', 'rar', '7z', 'apk'].includes(ext)) {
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
