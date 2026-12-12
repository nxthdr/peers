// Queries the BMP routing state of AS215011 (bmp.rib_current) through the public,
// read-only ClickHouse endpoint.

export const ENDPOINT = 'https://clickhouse.nxthdr.dev?user=read&password=read'

export interface PeerRow {
  /** First AS of the path: the neighbor that sent the route to AS215011 */
  asn: number
  name: string
  routes: number
  ipv4: number
  ipv6: number
  /** The BGP sessions the routes were received on: [router address, neighbor ASN, routes] */
  sessions: [string, number, number][]
}

// Current, post-policy routes only: stale routes (session lost) are left out.
// One row per neighbor AS, with its routes per BGP session.
export const PEERS_SQL = `
SELECT
  asn,
  dictGet('ipinfo.asn_to_name', 'as_name', asn) AS name,
  sum(n) AS routes,
  sum(n4) AS ipv4,
  sum(n6) AS ipv6,
  groupArray((router, peer_asn, n)) AS sessions
FROM
(
  SELECT
    as_path[1] AS asn,
    toString(router_addr) AS router,
    peer_asn,
    count() AS n,
    countIf(afi = 1) AS n4,
    countIf(afi = 2) AS n6
  FROM bmp.rib_current
  WHERE is_post_policy AND NOT stale AND asn != 0
  GROUP BY asn, router_addr, peer_asn
)
GROUP BY asn
FORMAT JSON`

// Country of each neighbor AS: the most common country of the prefixes it originates
// itself (by distinct prefix). A separate query, so that the list does not wait for it.
const COUNTRIES_SQL = `
SELECT asn, argMax(c, prefixes) AS country
FROM
(
  SELECT
    as_path[1] AS asn,
    country_asn(prefix_addr, 'country') AS c,
    uniqExact(prefix_addr, prefix_len) AS prefixes
  FROM bmp.rib_current
  WHERE is_post_policy AND NOT stale AND asn != 0 AND source_asn = asn
  GROUP BY asn, c
)
WHERE c != ''
GROUP BY asn
FORMAT JSON`

const TIMEOUT_MS = 20_000

async function query<T>(sql: string): Promise<T[]> {
  const response = await fetch(ENDPOINT, {
    method: 'POST',
    body: sql,
    signal: AbortSignal.timeout(TIMEOUT_MS),
  })
  if (!response.ok) {
    throw new Error(`ClickHouse returned ${response.status}: ${(await response.text()).slice(0, 200)}`)
  }
  return (await response.json()).data as T[]
}

// ClickHouse returns 64-bit integers as strings in JSON
type Raw<T> = { [K in keyof T]: T[K] extends number ? number | string : T[K] }

export async function fetchPeers(): Promise<PeerRow[]> {
  const rows = await query<Raw<PeerRow>>(PEERS_SQL)
  return rows.map((r) => ({
    ...r,
    asn: Number(r.asn),
    routes: Number(r.routes),
    ipv4: Number(r.ipv4),
    ipv6: Number(r.ipv6),
    sessions: r.sessions.map(([router, asn, n]) => [router, Number(asn), Number(n)] as [string, number, number]),
  }))
}

/** Country code (ISO 3166-1 alpha-2) of each neighbor AS */
export async function fetchCountries(): Promise<Map<number, string>> {
  const rows = await query<{ asn: number | string; country: string }>(COUNTRIES_SQL)
  return new Map(rows.map((r) => [Number(r.asn), r.country]))
}
