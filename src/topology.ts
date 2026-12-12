// Labels for the BMP routers and BGP sessions of AS215011. Routers and sessions
// missing from these maps are still shown, with their raw address or ASN.

/** 'unknown': a session missing from SESSIONS, so its kind is not known */
export type SessionKind = 'ixp' | 'transit' | 'internal' | 'unknown'

export interface Router {
  name: string
  city: string
}

export interface Session {
  name: string
  kind: SessionKind
  /** Shown next to the name, e.g. the public ASN behind a private one */
  note?: string
}

const IXP_AMS01: Router = { name: 'ixpams01', city: 'Amsterdam' }
const IXP_AMS02: Router = { name: 'ixpams02', city: 'Amsterdam' }
const IXP_CDG01: Router = { name: 'ixpcdg01', city: 'Paris' }
const IXP_CDG02: Router = { name: 'ixpcdg02', city: 'Paris' }
const IXP_FRA01: Router = { name: 'ixpfra01', city: 'Frankfurt' }

/** BMP router address (as sent by the router) → router */
export const ROUTERS: Record<string, Router> = {
  '2a0c:9a40:1072::756': IXP_AMS01,
  '2001:7f8:13::a521:5011:1': IXP_AMS01,
  '2a06:de00:50:ffff:beef::1': IXP_AMS01, // WireGuard tunnel to the core (BMP source since 2026-12)
  '2a0c:9a40:1072::768': IXP_AMS02,
  '2001:7f8:13::a500:9434:1': IXP_AMS02,
  '2a00:a4c0:2:1::143': IXP_CDG01,
  '2001:7f8:54::2:198': IXP_CDG01,
  '2a06:de00:50:ffff:babe::1': IXP_CDG01, // WireGuard tunnel to the core (since 2026-12-06)
  '2a00:a4c0:2:1::144': IXP_CDG02,
  '2001:7f8:54::2:200': IXP_CDG02,
  '2a0c:9a40:1::538': IXP_FRA01,
  '2a06:de00:50:ffff:cafe::1': IXP_FRA01,
  '2001:7f8:f2:e1:0:21:5011:1': IXP_FRA01,
  '2001:7f8:ca:1:0:21:5011:1': IXP_FRA01,
  '2001:19f0:5000:17e8:5400:6ff:feb0:bd': { name: 'vltams01', city: 'Amsterdam' },
  '2401:c080:2400:2736:5400:6ff:feba:e39d': { name: 'vltbom01', city: 'Mumbai' },
  '2001:19f0:6801:1c74:5400:5ff:fec5:fe27': { name: 'vltcdg01', city: 'Paris' },
  '2a05:f480:1c00:5ab:5400:6ff:feb0:bc': { name: 'vltcdg02', city: 'Paris' },
  '2001:19f0:0:37e9:5400:6ff:fe04:2c8d': { name: 'vltewr01', city: 'New York' },
  '2a05:f480:1800:3c22:5400:6ff:feba:e39e': { name: 'vltfra01', city: 'Frankfurt' },
  '2401:c080:1c02:3ef:5400:6ff:feba:e35f': { name: 'vlticn01', city: 'Seoul' },
  '2a05:f480:3000:2e70:5400:6ff:feba:e35c': { name: 'vltjnb01', city: 'Johannesburg' },
  '2001:19f0:6001:5ee:5400:6ff:feba:e35a': { name: 'vltlax01', city: 'Los Angeles' },
  '2001:19f0:9003:709:5400:6ff:feba:e3a0': { name: 'vltmia01', city: 'Miami' },
  '2401:c080:1000:5950:5400:6ff:feba:e35d': { name: 'vltnrt01', city: 'Tokyo' },
  '2001:19f0:b800:2b75:5400:7ff:fe28:a55a': { name: 'vltsao01', city: 'São Paulo' },
  '2401:c080:1400:7754:5400:6ff:fe04:2a96': { name: 'vltsgp01', city: 'Singapore' },
  '2a05:f480:2000:1444:5400:6ff:feba:e360': { name: 'vltsto01', city: 'Stockholm' },
  '2401:c080:1800:42dd:5400:6ff:feba:e35e': { name: 'vltsyd01', city: 'Sydney' },
}

/** ASN of the BGP neighbor (the session) → session */
export const SESSIONS: Record<number, Session> = {
  51706: { name: 'France-IX', kind: 'ixp' },
  47498: { name: 'FogIXP', kind: 'ixp' },
  34307: { name: 'NL-ix', kind: 'ixp' },
  202409: { name: 'LocIX', kind: 'ixp' },
  13335: { name: 'Cloudflare', kind: 'ixp' },
  34927: { name: 'iFog', kind: 'transit' },
  6939: { name: 'Hurricane Electric', kind: 'transit' },
  64515: { name: 'Vultr', kind: 'transit', note: 'AS20473' },
  65000: { name: 'nxthdr core', kind: 'internal' },
}

/** Private ASNs whose real network is known (first AS of the path) */
export const PRIVATE_ASN_NAMES: Record<number, string> = {
  64515: 'Vultr (private ASN of AS20473)',
}

export function routerOf(addr: string): Router {
  const plain = addr.replace(/^::ffff:/, '')
  return ROUTERS[plain] ?? { name: plain, city: '' }
}

export function sessionOf(asn: number): Session {
  return SESSIONS[asn] ?? { name: `AS${asn}`, kind: 'unknown' }
}

export function isPrivateAsn(asn: number): boolean {
  return (asn >= 64512 && asn <= 65534) || (asn >= 4200000000 && asn <= 4294967294)
}
