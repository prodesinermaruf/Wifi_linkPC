import dgram from 'dgram';
import os from 'os';
import type { DevicePlatform, NetworkConnectionKind, NetworkInterfaceDetail } from '../src/types.ts';

export const DISCOVERY_UDP_PORT = 47899;
export const BEACON_PREFIX = 'WL1|';
export const PROBE_PAYLOAD = 'WL1_PROBE';
export const MULTICAST_GROUP = '239.255.87.76';
export const PEER_STALE_MS = 20_000;

export interface UdpDiscoveredPeer {
  peerId: string;
  deviceName: string;
  platform: DevicePlatform;
  host: string;
  port: number;
  fingerprint: string;
  lastSeenMs: number;
  connectionKind: NetworkConnectionKind;
}

export function classifyNetworkInterface(
  name: string,
  address: string,
  internal: boolean
): NetworkConnectionKind {
  if (internal) return 'LOOPBACK';
  const lower = name.toLowerCase();

  // Hotspot / SoftAP subnets & interface names (Android 192.168.43.x, Wi-Fi Direct 192.168.49.x, iOS 172.20.10.x)
  if (
    lower.includes('ap') ||
    lower.includes('softap') ||
    lower.includes('hotspot') ||
    address.startsWith('192.168.43.') ||
    address.startsWith('192.168.49.') ||
    address.startsWith('172.20.10.')
  ) {
    return 'MOBILE_HOTSPOT';
  }

  if (
    lower.includes('usb') ||
    lower.includes('rndis') ||
    lower.includes('tether') ||
    address.startsWith('192.168.42.')
  ) {
    return 'USB_TETHER';
  }

  if (
    lower.startsWith('wl') ||
    lower.includes('wifi') ||
    lower.includes('wi-fi') ||
    lower.includes('airport')
  ) {
    return 'WIFI';
  }

  return 'ETHERNET_LAN';
}

export function computeIpv4Broadcast(ip: string, netmask: string): string | null {
  const ipParts = ip.split('.').map(Number);
  const maskParts = netmask.split('.').map(Number);
  if (ipParts.length !== 4 || maskParts.length !== 4) return null;
  if (ipParts.some(Number.isNaN) || maskParts.some(Number.isNaN)) return null;
  const bcast = ipParts.map((oct, i) => (oct | (~maskParts[i] & 0xff)) & 0xff);
  return bcast.join('.');
}

export function inspectNetworkTopology(): {
  primaryIp: string | null;
  primaryIface: string | null;
  primaryKind: NetworkConnectionKind;
  primaryBroadcast: string | null;
  hotspotDetected: boolean;
  interfaces: NetworkInterfaceDetail[];
  broadcastTargets: string[];
} {
  const raw = os.networkInterfaces();
  const interfaces: NetworkInterfaceDetail[] = [];
  const broadcastTargets = new Set<string>(['255.255.255.255']);
  let primaryIp: string | null = null;
  let primaryIface: string | null = null;
  let primaryKind: NetworkConnectionKind = 'LOOPBACK';
  let primaryBroadcast: string | null = null;
  let hotspotDetected = false;

  for (const [name, addrs] of Object.entries(raw)) {
    if (!addrs) continue;
    for (const addr of addrs) {
      const kind = classifyNetworkInterface(name, addr.address, addr.internal);
      const bcast =
        addr.family === 'IPv4' && !addr.internal
          ? computeIpv4Broadcast(addr.address, addr.netmask)
          : null;
      if (bcast) broadcastTargets.add(bcast);
      if (kind === 'MOBILE_HOTSPOT') hotspotDetected = true;

      interfaces.push({
        name,
        address: addr.address,
        netmask: addr.netmask,
        family: addr.family === 'IPv4' ? 'IPv4' : 'IPv6',
        mac: addr.mac,
        internal: addr.internal,
        cidr: addr.cidr ?? null,
        connectionKind: kind,
        broadcastAddress: bcast,
      });

      if (addr.family === 'IPv4' && !addr.internal) {
        const shouldPrefer =
          !primaryIp ||
          (primaryKind === 'ETHERNET_LAN' && (kind === 'WIFI' || kind === 'MOBILE_HOTSPOT'));
        if (shouldPrefer) {
          primaryIp = addr.address;
          primaryIface = name;
          primaryKind = kind;
          primaryBroadcast = bcast;
        }
      }
    }
  }

  const hotspotGateways = new Set<string>(['192.168.43.1', '192.168.49.1', '172.20.10.1']);
  for (const iface of interfaces) {
    if (iface.family === 'IPv4' && !iface.internal) {
      const parts = iface.address.split('.');
      if (parts.length === 4) {
        const gw = `${parts[0]}.${parts[1]}.${parts[2]}.1`;
        if (gw !== iface.address) {
          hotspotGateways.add(gw);
        }
      }
    }
  }
  for (const gw of hotspotGateways) {
    broadcastTargets.add(gw);
  }

  return {
    primaryIp,
    primaryIface,
    primaryKind,
    primaryBroadcast,
    hotspotDetected,
    interfaces,
    broadcastTargets: Array.from(broadcastTargets),
  };
}

export function isSameSubnetIpv4(candidateIp: string): boolean {
  const clean = String(candidateIp || '').replace(/^::ffff:/i, '').trim();
  if (!clean || clean === '127.0.0.1' || clean === '::1') return true;
  const raw = os.networkInterfaces();
  const candParts = clean.split('.').map(Number);
  if (candParts.length !== 4 || candParts.some(Number.isNaN)) return false;

  for (const addrs of Object.values(raw)) {
    if (!addrs) continue;
    for (const addr of addrs) {
      if (addr.family !== 'IPv4' || addr.internal) continue;
      const localParts = addr.address.split('.').map(Number);
      const maskParts = addr.netmask.split('.').map(Number);
      if (localParts.length !== 4 || maskParts.length !== 4) continue;
      const match = [0, 1, 2, 3].every(
        (i) => (localParts[i] & maskParts[i]) === (candParts[i] & maskParts[i])
      );
      if (match) return true;
    }
  }
  return false;
}

export class LanDiscoveryService {
  private socket: dgram.Socket | null = null;
  private beaconTimer: NodeJS.Timeout | null = null;
  private cleanupTimer: NodeJS.Timeout | null = null;
  private peers = new Map<string, UdpDiscoveredPeer>();

  constructor(
    private readonly getLocalBeacon: () => {
      peerId: string;
      deviceName: string;
      port: number | null;
      fingerprint: string;
    },
    private readonly onPeersChanged: (peers: UdpDiscoveredPeer[]) => void,
    private readonly onBeaconLog?: (msg: string) => void
  ) {}

  public start() {
    if (this.socket) return;

    const sock = dgram.createSocket({ type: 'udp4', reuseAddr: true });
    this.socket = sock;

    sock.on('error', (err) => {
      this.onBeaconLog?.(`UDP discovery socket warning: ${err.message}`);
    });

    sock.on('message', (msgBuf, rinfo) => {
      const text = msgBuf.toString('utf8').trim();
      const local = this.getLocalBeacon();

      if (text === PROBE_PAYLOAD) {
        if (local.port) {
          this.sendBeaconTo(rinfo.address, rinfo.port);
        }
        return;
      }

      if (!text.startsWith(BEACON_PREFIX)) return;
      try {
        const parsed = JSON.parse(text.slice(BEACON_PREFIX.length)) as {
          peerId?: string;
          deviceName?: string;
          platform?: DevicePlatform;
          port?: number;
          fingerprint?: string;
        };
        if (!parsed.peerId || parsed.peerId === local.peerId || !parsed.port) return;

        const kind = classifyNetworkInterface('udp', rinfo.address, false);
        const existing = this.peers.get(parsed.peerId);
        const nextPeer: UdpDiscoveredPeer = {
          peerId: parsed.peerId,
          deviceName: parsed.deviceName || `${rinfo.address}:${parsed.port}`,
          platform: parsed.platform || 'ANDROID_PHONE',
          host: rinfo.address,
          port: parsed.port,
          fingerprint: parsed.fingerprint || '',
          lastSeenMs: Date.now(),
          connectionKind: kind,
        };
        this.peers.set(parsed.peerId, nextPeer);
        if (!existing || existing.host !== nextPeer.host || existing.port !== nextPeer.port) {
          this.onBeaconLog?.(
            `Discovered ${nextPeer.deviceName} (${nextPeer.host}:${nextPeer.port} · ${kind})`
          );
        }
        this.onPeersChanged(this.getPeers());
      } catch {
        // Ignore malformed UDP packets
      }
    });

    sock.bind(DISCOVERY_UDP_PORT, '0.0.0.0', () => {
      try {
        sock.setBroadcast(true);
      } catch {
        // ignore
      }
      try {
        sock.addMembership(MULTICAST_GROUP);
      } catch {
        // Multicast optional when hotspot disables multicast
      }
      this.broadcastProbeAndBeacon();
    });

    this.beaconTimer = setInterval(() => {
      this.broadcastProbeAndBeacon();
    }, 3500);

    this.cleanupTimer = setInterval(() => {
      const now = Date.now();
      let changed = false;
      for (const [id, peer] of this.peers.entries()) {
        if (now - peer.lastSeenMs > PEER_STALE_MS) {
          this.peers.delete(id);
          changed = true;
        }
      }
      if (changed) {
        this.onPeersChanged(this.getPeers());
      }
    }, 5000);
  }

  public stop() {
    if (this.beaconTimer) {
      clearInterval(this.beaconTimer);
      this.beaconTimer = null;
    }
    if (this.cleanupTimer) {
      clearInterval(this.cleanupTimer);
      this.cleanupTimer = null;
    }
    if (this.socket) {
      try {
        this.socket.close();
      } catch {
        // ignore
      }
      this.socket = null;
    }
  }

  public broadcastProbeAndBeacon() {
    if (!this.socket) return;
    const topo = inspectNetworkTopology();
    const local = this.getLocalBeacon();
    const probeBuf = Buffer.from(PROBE_PAYLOAD, 'utf8');

    for (const target of topo.broadcastTargets) {
      try {
        this.socket.send(probeBuf, DISCOVERY_UDP_PORT, target);
      } catch {
        // ignore
      }
    }

    if (local.port) {
      const beaconPayload =
        BEACON_PREFIX +
        JSON.stringify({
          peerId: local.peerId,
          deviceName: local.deviceName,
          platform: 'DESKTOP',
          port: local.port,
          fingerprint: local.fingerprint,
        });
      const buf = Buffer.from(beaconPayload, 'utf8');
      for (const target of topo.broadcastTargets) {
        try {
          this.socket.send(buf, DISCOVERY_UDP_PORT, target);
        } catch {
          // ignore
        }
      }
      try {
        this.socket.send(buf, DISCOVERY_UDP_PORT, MULTICAST_GROUP);
      } catch {
        // ignore
      }
    }
  }

  private sendBeaconTo(address: string, port: number) {
    if (!this.socket) return;
    const local = this.getLocalBeacon();
    if (!local.port) return;
    const beaconPayload =
      BEACON_PREFIX +
      JSON.stringify({
        peerId: local.peerId,
        deviceName: local.deviceName,
        platform: 'DESKTOP',
        port: local.port,
        fingerprint: local.fingerprint,
      });
    try {
      this.socket.send(Buffer.from(beaconPayload, 'utf8'), port, address);
    } catch {
      // ignore
    }
  }

  public getPeers(): UdpDiscoveredPeer[] {
    return Array.from(this.peers.values());
  }
}
