import dgram from 'dgram';
import net from 'net';
import os from 'os';
import tls from 'tls';
import crypto from 'crypto';
import type { DevicePlatform, NetworkConnectionKind, NetworkInterfaceDetail } from '../src/types.ts';
import { encodeControlPacket, WirePacketDecoder } from './wireProtocol.ts';

export const DISCOVERY_UDP_PORT = 47899;
export const MDNS_PORT = 5353;
export const MDNS_MULTICAST_ADDR = '224.0.0.251';
export const MDNS_SERVICE_TYPE = '_wifilink._tcp.local';
export const BEACON_PREFIX = 'WL1|';
export const PROBE_PAYLOAD = 'WL1_PROBE';
export const MULTICAST_GROUP = '239.255.87.76';
export const PEER_STALE_MS = 22_000;

export interface UdpDiscoveredPeer {
  peerId: string;
  deviceName: string;
  platform: DevicePlatform;
  host: string;
  port: number;
  fingerprint: string;
  lastSeenMs: number;
  connectionKind: NetworkConnectionKind;
  discoverySource: 'UDP_LAN' | 'MDNS' | 'SUBNET_SCAN';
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

export function isPrivateOrLinkLocalIpv4(cleanIp: string): boolean {
  const parts = cleanIp.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) return false;
  const [a, b] = parts;
  if (a === 10) return true;
  if (a === 192 && b === 168) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 127) return true;
  return false;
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

  // Also allow private RFC1918 / Hotspot bridge LANs matching Android's isSiteLocalAddress check
  return isPrivateOrLinkLocalIpv4(clean);
}

// --- Pure-Node mDNS Wire Helpers (_wifilink._tcp.local.) ---
function encodeDnsName(fqdn: string): Buffer {
  const labels = fqdn
    .replace(/\.$/, '')
    .split('.')
    .filter(Boolean);
  const parts: Buffer[] = [];
  for (const label of labels) {
    const b = Buffer.from(label, 'utf8').subarray(0, 63);
    parts.push(Buffer.from([b.length]), b);
  }
  parts.push(Buffer.from([0]));
  return Buffer.concat(parts);
}

function readDnsName(buf: Buffer, offset: number): { name: string; nextOffset: number } {
  const labels: string[] = [];
  let pos = offset;
  let jumped = false;
  let jumpReturnOffset = offset;
  let hops = 0;

  while (pos < buf.length && hops < 32) {
    hops += 1;
    const len = buf[pos];
    if (len === 0) {
      if (!jumped) jumpReturnOffset = pos + 1;
      break;
    }
    if ((len & 0xc0) === 0xc0) {
      if (pos + 1 >= buf.length) break;
      const ptr = ((len & 0x3f) << 8) | buf[pos + 1];
      if (!jumped) jumpReturnOffset = pos + 2;
      jumped = true;
      pos = ptr;
      continue;
    }
    pos += 1;
    if (pos + len > buf.length) break;
    labels.push(buf.subarray(pos, pos + len).toString('utf8'));
    pos += len;
    if (!jumped) jumpReturnOffset = pos;
  }

  return { name: labels.join('.'), nextOffset: jumpReturnOffset };
}

function encodeDnsRecord(name: string, type: number, ttl: number, rdata: Buffer, cacheFlush = true): Buffer {
  const nameBuf = encodeDnsName(name);
  const tail = Buffer.alloc(10);
  tail.writeUInt16BE(type, 0);
  tail.writeUInt16BE(cacheFlush ? 0x8001 : 0x0001, 2);
  tail.writeUInt32BE(ttl, 4);
  tail.writeUInt16BE(rdata.length, 8);
  return Buffer.concat([nameBuf, tail, rdata]);
}

function buildMdnsPtrQuery(): Buffer {
  const header = Buffer.alloc(12, 0);
  header.writeUInt16BE(1, 4); // qdcount = 1
  const qname = encodeDnsName(MDNS_SERVICE_TYPE);
  const qtail = Buffer.alloc(4);
  qtail.writeUInt16BE(12, 0); // QTYPE PTR
  qtail.writeUInt16BE(1, 2); // QCLASS IN
  return Buffer.concat([header, qname, qtail]);
}

function buildMdnsServiceAnnouncement(params: {
  peerId: string;
  deviceName: string;
  port: number;
  fingerprint: string;
  ipv4: string;
}): Buffer {
  const shortId = params.peerId.slice(0, 8);
  const instanceName = `WiFiLink-${shortId}.${MDNS_SERVICE_TYPE}`;
  const hostTarget = `wifilink-${shortId}.local`;

  const ptrRecord = encodeDnsRecord(
    MDNS_SERVICE_TYPE,
    12,
    120,
    encodeDnsName(instanceName),
    false
  );

  const srvHead = Buffer.alloc(6);
  srvHead.writeUInt16BE(0, 0);
  srvHead.writeUInt16BE(0, 2);
  srvHead.writeUInt16BE(params.port, 4);
  const srvRecord = encodeDnsRecord(
    instanceName,
    33,
    120,
    Buffer.concat([srvHead, encodeDnsName(hostTarget)]),
    true
  );

  const txtEntries = [
    `id=${params.peerId}`,
    `name=${params.deviceName.slice(0, 36)}`,
    'plat=DESKTOP',
    `fp=${params.fingerprint}`,
  ];
  const txtBuf = Buffer.concat(
    txtEntries.map((entry) => {
      const b = Buffer.from(entry, 'utf8').subarray(0, 255);
      return Buffer.concat([Buffer.from([b.length]), b]);
    })
  );
  const txtRecord = encodeDnsRecord(instanceName, 16, 120, txtBuf, true);

  const ipParts = params.ipv4.split('.').map(Number);
  const records = [ptrRecord, srvRecord, txtRecord];
  if (ipParts.length === 4 && ipParts.every((n) => !Number.isNaN(n))) {
    records.push(encodeDnsRecord(hostTarget, 1, 120, Buffer.from(ipParts), true));
  }

  const header = Buffer.alloc(12, 0);
  header.writeUInt16BE(0x8400, 2); // standard authoritative response
  header.writeUInt16BE(records.length, 6); // ancount
  return Buffer.concat([header, ...records]);
}

function checkTcpPortOpen(host: string, port: number, timeoutMs = 280): Promise<boolean> {
  return new Promise((resolve) => {
    const sock = net.createConnection({ host, port });
    let done = false;
    const finish = (ok: boolean) => {
      if (done) return;
      done = true;
      sock.destroy();
      resolve(ok);
    };
    sock.setTimeout(timeoutMs);
    sock.once('connect', () => finish(true));
    sock.once('timeout', () => finish(false));
    sock.once('error', () => finish(false));
  });
}

function probeTlsHelloPeer(
  host: string,
  port: number,
  localIdentity: { peerId: string; deviceName: string; fingerprint: string; keyPem: string; certPem: string }
): Promise<{
  peerId: string;
  deviceName: string;
  platform: DevicePlatform;
  fingerprint: string;
} | null> {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (val: {
      peerId: string;
      deviceName: string;
      platform: DevicePlatform;
      fingerprint: string;
    } | null) => {
      if (settled) return;
      settled = true;
      resolve(val);
    };

    const socket = tls.connect(
      {
        host,
        port,
        key: localIdentity.keyPem,
        cert: localIdentity.certPem,
        rejectUnauthorized: false,
        minVersion: 'TLSv1.2',
      },
      () => {
        const hello = {
          type: 'hello',
          peerId: localIdentity.peerId,
          deviceName: localIdentity.deviceName,
          platform: 'DESKTOP',
          fingerprint: localIdentity.fingerprint,
          nonce: crypto.randomBytes(16).toString('hex'),
          protocolVersion: 1,
        };
        socket.write(encodeControlPacket(hello));
      }
    );

    const decoder = new WirePacketDecoder();
    socket.setTimeout(1200);
    socket.on('data', (chunk) => {
      try {
        const pkts = decoder.push(chunk);
        for (const pkt of pkts) {
          if (pkt.kind === 'control' && pkt.message.type === 'hello') {
            const msg = pkt.message;
            socket.destroy();
            finish({
              peerId: String(msg.peerId || `${host}:${port}`),
              deviceName: String(msg.deviceName || `${host}:${port}`),
              platform: (String(msg.platform || 'ANDROID_PHONE') as DevicePlatform),
              fingerprint: String(msg.fingerprint || ''),
            });
            return;
          }
        }
      } catch {
        socket.destroy();
        finish(null);
      }
    });
    socket.once('timeout', () => {
      socket.destroy();
      finish(null);
    });
    socket.once('error', () => {
      socket.destroy();
      finish(null);
    });
  });
}

export class LanDiscoveryService {
  private socket: dgram.Socket | null = null;
  private mdnsSocket: dgram.Socket | null = null;
  private beaconTimer: NodeJS.Timeout | null = null;
  private cleanupTimer: NodeJS.Timeout | null = null;
  private peers = new Map<string, UdpDiscoveredPeer>();
  private subnetSweepInFlight: Promise<UdpDiscoveredPeer[]> | null = null;

  constructor(
    private readonly getLocalBeacon: () => {
      peerId: string;
      deviceName: string;
      port: number | null;
      fingerprint: string;
      keyPem?: string;
      certPem?: string;
    },
    private readonly onPeersChanged: (peers: UdpDiscoveredPeer[]) => void,
    private readonly onBeaconLog?: (msg: string) => void
  ) {}

  public start() {
    this.startUdp47899();
    this.startMdns5353();

    if (!this.beaconTimer) {
      this.beaconTimer = setInterval(() => {
        this.broadcastProbeAndBeacon();
      }, 3500);
    }

    if (!this.cleanupTimer) {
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
  }

  private startUdp47899() {
    if (this.socket) return;
    const sock = dgram.createSocket({ type: 'udp4', reuseAddr: true });
    this.socket = sock;

    sock.on('error', (err) => {
      this.onBeaconLog?.(`UDP 47899 warning: ${err.message}`);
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

        this.upsertDiscoveredPeer({
          peerId: parsed.peerId,
          deviceName: parsed.deviceName || `${rinfo.address}:${parsed.port}`,
          platform: parsed.platform || 'ANDROID_PHONE',
          host: rinfo.address,
          port: parsed.port,
          fingerprint: parsed.fingerprint || '',
          lastSeenMs: Date.now(),
          connectionKind: classifyNetworkInterface('udp', rinfo.address, false),
          discoverySource: 'UDP_LAN',
        });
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
  }

  private startMdns5353() {
    if (this.mdnsSocket) return;
    const msock = dgram.createSocket({ type: 'udp4', reuseAddr: true });
    this.mdnsSocket = msock;

    msock.on('error', (err) => {
      this.onBeaconLog?.(`mDNS 5353 warning: ${err.message}`);
    });

    msock.on('message', (buf, rinfo) => {
      this.handleMdnsPacket(buf, rinfo.address);
    });

    msock.bind(MDNS_PORT, '0.0.0.0', () => {
      try {
        msock.setMulticastTTL(255);
        msock.setMulticastLoopback(false);
        const topo = inspectNetworkTopology();
        let joinedAny = false;
        for (const iface of topo.interfaces) {
          if (iface.family === 'IPv4' && !iface.internal) {
            try {
              msock.addMembership(MDNS_MULTICAST_ADDR, iface.address);
              joinedAny = true;
            } catch {
              // ignore interface-specific error
            }
          }
        }
        if (!joinedAny) {
          msock.addMembership(MDNS_MULTICAST_ADDR);
        }
      } catch {
        // mDNS multicast optional if OS restricts
      }
      this.sendMdnsBurst();
    });
  }

  private handleMdnsPacket(buf: Buffer, senderIp: string) {
    if (buf.length < 12) return;
    const flags = buf.readUInt16BE(2);
    const isResponse = (flags & 0x8000) !== 0;
    const qdCount = buf.readUInt16BE(4);
    const anCount = buf.readUInt16BE(6);
    const nsCount = buf.readUInt16BE(8);
    const arCount = buf.readUInt16BE(10);

    let offset = 12;
    let shouldReplyToQuery = false;

    for (let i = 0; i < qdCount && offset < buf.length; i++) {
      const { name, nextOffset } = readDnsName(buf, offset);
      if (nextOffset + 4 > buf.length) return;
      const lower = name.toLowerCase();
      if (lower.includes('_wifilink._tcp')) {
        shouldReplyToQuery = true;
      }
      offset = nextOffset + 4;
    }

    const totalRecords = anCount + nsCount + arCount;
    const ptrInstances = new Set<string>();
    const srvByName = new Map<string, { port: number; target: string }>();
    const txtByName = new Map<string, Record<string, string>>();
    const ipv4ByHost = new Map<string, string>();

    for (let i = 0; i < totalRecords && offset < buf.length; i++) {
      const { name, nextOffset } = readDnsName(buf, offset);
      if (nextOffset + 10 > buf.length) break;
      const type = buf.readUInt16BE(nextOffset);
      const rdlen = buf.readUInt16BE(nextOffset + 8);
      const rdataStart = nextOffset + 10;
      const rdataEnd = rdataStart + rdlen;
      if (rdataEnd > buf.length) break;

      const lowerName = name.toLowerCase();
      if (type === 12) {
        const target = readDnsName(buf, rdataStart).name;
        if (lowerName.includes('_wifilink._tcp')) {
          ptrInstances.add(target);
        }
      } else if (type === 33 && rdlen >= 6) {
        const port = buf.readUInt16BE(rdataStart + 4);
        const target = readDnsName(buf, rdataStart + 6).name;
        srvByName.set(lowerName, { port, target: target.toLowerCase() });
      } else if (type === 16) {
        const kv: Record<string, string> = {};
        let p = rdataStart;
        while (p < rdataEnd) {
          const slen = buf[p];
          p += 1;
          if (p + slen > rdataEnd) break;
          const str = buf.subarray(p, p + slen).toString('utf8');
          const eqIdx = str.indexOf('=');
          if (eqIdx > 0) {
            kv[str.slice(0, eqIdx)] = str.slice(eqIdx + 1);
          }
          p += slen;
        }
        txtByName.set(lowerName, kv);
      } else if (type === 1 && rdlen === 4) {
        const ip = `${buf[rdataStart]}.${buf[rdataStart + 1]}.${buf[rdataStart + 2]}.${buf[rdataStart + 3]}`;
        ipv4ByHost.set(lowerName, ip);
      }
      offset = rdataEnd;
    }

    if (!isResponse && shouldReplyToQuery) {
      this.sendMdnsAnnouncement();
    }

    const local = this.getLocalBeacon();
    const candidates = new Set<string>([
      ...ptrInstances,
      ...Array.from(srvByName.keys()).filter((n) => n.includes('_wifilink._tcp')),
    ]);

    for (const instance of candidates) {
      const key = instance.toLowerCase();
      const srv = srvByName.get(key);
      if (!srv || !srv.port) continue;
      const txt = txtByName.get(key) || {};
      const peerId = txt.id || instance.split('.')[0];
      if (!peerId || peerId === local.peerId) continue;

      const resolvedHost = ipv4ByHost.get(srv.target) || senderIp;
      if (!resolvedHost) continue;

      const platRaw = txt.plat || 'ANDROID_PHONE';
      const platform: DevicePlatform =
        platRaw === 'ANDROID_PHONE' ||
        platRaw === 'ANDROID_TABLET' ||
        platRaw === 'ANDROID_DEX' ||
        platRaw === 'DESKTOP'
          ? platRaw
          : 'ANDROID_PHONE';

      this.upsertDiscoveredPeer({
        peerId,
        deviceName: txt.name || instance.split('.')[0] || `${resolvedHost}:${srv.port}`,
        platform,
        host: resolvedHost,
        port: srv.port,
        fingerprint: txt.fp || '',
        lastSeenMs: Date.now(),
        connectionKind: classifyNetworkInterface('mdns', resolvedHost, false),
        discoverySource: 'MDNS',
      });
    }
  }

  private upsertDiscoveredPeer(nextPeer: UdpDiscoveredPeer) {
    const cleanHost = nextPeer.host.replace(/^::ffff:/i, '').trim();
    const local = this.getLocalBeacon();
    if (nextPeer.peerId === local.peerId) return;

    // Ignore packets echoed from our own local interfaces on the same host port
    const ownIps = new Set(
      inspectNetworkTopology()
        .interfaces.filter((i) => i.family === 'IPv4')
        .map((i) => i.address)
    );
    if ((cleanHost === '127.0.0.1' || ownIps.has(cleanHost)) && nextPeer.port === local.port) {
      return;
    }

    // Deduplicate if mDNS unresolved instance name ("WiFiLink-xxxx") and full UDP UUID share the same host:port
    for (const [existingId, existingPeer] of this.peers.entries()) {
      if (
        existingId !== nextPeer.peerId &&
        existingPeer.host === cleanHost &&
        existingPeer.port === nextPeer.port
      ) {
        if (nextPeer.peerId.startsWith('WiFiLink-') && !existingId.startsWith('WiFiLink-')) {
          existingPeer.lastSeenMs = nextPeer.lastSeenMs;
          if (!existingPeer.fingerprint && nextPeer.fingerprint) {
            existingPeer.fingerprint = nextPeer.fingerprint;
          }
          this.onPeersChanged(this.getPeers());
          return;
        }
        this.peers.delete(existingId);
      }
    }

    const existing = this.peers.get(nextPeer.peerId);
    const merged: UdpDiscoveredPeer = {
      ...nextPeer,
      host: cleanHost,
      fingerprint: nextPeer.fingerprint || existing?.fingerprint || '',
      deviceName:
        nextPeer.deviceName || existing?.deviceName || `${cleanHost}:${nextPeer.port}`,
    };
    this.peers.set(merged.peerId, merged);
    if (!existing || existing.host !== merged.host || existing.port !== merged.port) {
      this.onBeaconLog?.(
        `Discovered via ${merged.discoverySource}: ${merged.deviceName} (${merged.host}:${merged.port})`
      );
    }
    this.onPeersChanged(this.getPeers());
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
    if (this.mdnsSocket) {
      try {
        this.mdnsSocket.close();
      } catch {
        // ignore
      }
      this.mdnsSocket = null;
    }
  }

  private sendMdnsAnnouncement() {
    if (!this.mdnsSocket) return;
    const local = this.getLocalBeacon();
    const topo = inspectNetworkTopology();
    if (!local.port || !topo.primaryIp) return;
    const packet = buildMdnsServiceAnnouncement({
      peerId: local.peerId,
      deviceName: local.deviceName,
      port: local.port,
      fingerprint: local.fingerprint,
      ipv4: topo.primaryIp,
    });
    try {
      this.mdnsSocket.send(packet, MDNS_PORT, MDNS_MULTICAST_ADDR);
    } catch {
      // ignore
    }
  }

  private sendMdnsBurst() {
    if (!this.mdnsSocket) return;
    const q = buildMdnsPtrQuery();
    try {
      this.mdnsSocket.send(q, MDNS_PORT, MDNS_MULTICAST_ADDR);
    } catch {
      // ignore
    }
    this.sendMdnsAnnouncement();
  }

  public broadcastProbeAndBeacon() {
    this.sendMdnsBurst();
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

  public async sweepSubnetTlsPeers(): Promise<UdpDiscoveredPeer[]> {
    if (this.subnetSweepInFlight) return this.subnetSweepInFlight;
    const local = this.getLocalBeacon();
    const { keyPem, certPem } = local;
    if (!keyPem || !certPem) return this.getPeers();

    this.subnetSweepInFlight = (async () => {
      const topo = inspectNetworkTopology();
      const ownIps = new Set(
        topo.interfaces.filter((i) => i.family === 'IPv4').map((i) => i.address)
      );

      const candidateHosts = new Set<string>(['192.168.43.1', '192.168.49.1', '172.20.10.1']);
      for (const iface of topo.interfaces) {
        if (iface.family !== 'IPv4' || iface.internal) continue;
        // Skip Virtual/Link-Local 169.254.x.x cloud container interface from full 254 scan unless small
        if (iface.address.startsWith('169.254.')) continue;
        const parts = iface.address.split('.');
        if (parts.length !== 4) continue;
        const prefix = `${parts[0]}.${parts[1]}.${parts[2]}`;
        for (let last = 1; last <= 254; last++) {
          const ip = `${prefix}.${last}`;
          if (!ownIps.has(ip)) candidateHosts.add(ip);
        }
      }

      const hosts = Array.from(candidateHosts).filter((ip) => !ownIps.has(ip));
      const openHosts: string[] = [];
      const batchSize = 36;
      for (let i = 0; i < hosts.length; i += batchSize) {
        const batch = hosts.slice(i, i + batchSize);
        const results = await Promise.all(
          batch.map(async (ip) => ((await checkTcpPortOpen(ip, 49152, 240)) ? ip : null))
        );
        for (const hit of results) {
          if (hit) openHosts.push(hit);
        }
      }

      for (const ip of openHosts) {
        const info = await probeTlsHelloPeer(ip, 49152, {
          peerId: local.peerId,
          deviceName: local.deviceName,
          fingerprint: local.fingerprint,
          keyPem,
          certPem,
        });
        if (!info || info.peerId === local.peerId) continue;
        this.upsertDiscoveredPeer({
          peerId: info.peerId,
          deviceName: info.deviceName,
          platform: info.platform,
          host: ip,
          port: 49152,
          fingerprint: info.fingerprint,
          lastSeenMs: Date.now(),
          connectionKind: classifyNetworkInterface('subnet', ip, false),
          discoverySource: 'SUBNET_SCAN',
        });
      }

      return this.getPeers();
    })().finally(() => {
      this.subnetSweepInFlight = null;
    });

    return this.subnetSweepInFlight;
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
