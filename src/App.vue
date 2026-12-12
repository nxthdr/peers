<template>
  <AppHeader />

  <main class="page">
    <section class="hero">
      <p class="eyebrow">AS215011 · live BGP data</p>
      <h1>Who we peer with</h1>
      <p class="lead">
        Every network that sends routes to AS215011, read from the routing state our
        <a href="https://github.com/nxthdr/risotto" target="_blank" rel="noopener">BMP collector</a>
        rebuilds in ClickHouse. Current routes only: a network appears as soon as it
        announces a route to us, and disappears when it withdraws them.
      </p>

      <dl class="stats">
        <div class="stat">
          <dt>Networks</dt>
          <dd>{{ ready ? fmt(visiblePeers.length) : '—' }}</dd>
        </div>
        <div class="stat">
          <dt>Routes</dt>
          <dd>{{ ready ? fmtShort(totalRoutes) : '—' }}</dd>
        </div>
        <div class="stat">
          <dt>Cities</dt>
          <dd>{{ ready ? cities.length : '—' }}</dd>
        </div>
        <div class="stat">
          <dt>BMP routers</dt>
          <dd>{{ ready ? routers : '—' }}</dd>
        </div>
      </dl>
    </section>

    <section v-if="error" class="notice notice-error" role="alert">
      <div class="notice-body">
        <strong>Couldn't reach the routing database.</strong>
        <span>clickhouse.nxthdr.dev didn't answer. This is usually temporary: try again in a moment.</span>
        <details class="notice-details">
          <summary>Technical details</summary>
          <code>{{ error }}</code>
        </details>
      </div>
      <button class="btn btn-primary" @click="load">Retry</button>
    </section>

    <section v-else class="peers" aria-labelledby="networks-heading">
      <h2 id="networks-heading" class="sr-only">Networks</h2>

      <div class="filters" role="group" aria-label="Where we receive routes">
        <template v-if="loading">
          <span v-for="i in 5" :key="i" class="filter-skeleton skeleton" />
        </template>
        <template v-else>
          <div v-for="group in locationGroups" :key="group.kind" class="filter-group">
            <span class="filter-label">{{ group.label }}</span>
            <button
              v-for="loc in group.locations"
              :key="loc.name"
              class="filter"
              :class="[`filter-${loc.kind}`, { active: locationFilter === loc.name }]"
              :aria-pressed="locationFilter === loc.name"
              :title="loc.cities.join(' · ') || undefined"
              @click="toggleLocation(loc)"
            >
              <span class="filter-dot" aria-hidden="true" />
              {{ loc.name }}
              <span class="filter-count">{{ loc.kind === 'transit' ? fmtShort(loc.routes) : fmt(loc.peers) }}</span>
              <span class="sr-only">
                {{ loc.kind === 'transit' ? 'routes' : loc.peers === 1 ? 'network' : 'networks' }}<template
                  v-if="loc.cities.length"
                >, {{ loc.cities.join(', ') }}</template>
              </span>
            </button>
          </div>
        </template>
      </div>

      <div class="toolbar">
        <label class="search">
          <svg aria-hidden="true" viewBox="0 0 20 20" width="16" height="16"><path fill="currentColor" d="M8.5 3a5.5 5.5 0 0 1 4.38 8.82l3.65 3.65a.75.75 0 1 1-1.06 1.06l-3.65-3.65A5.5 5.5 0 1 1 8.5 3m0 1.5a4 4 0 1 0 0 8 4 4 0 0 0 0-8"/></svg>
          <span class="sr-only">Search networks</span>
          <input v-model.trim="search" type="search" placeholder="Search by name, ASN or country code" />
        </label>
        <div class="segmented" role="group" aria-label="Session type">
          <button
            v-for="k in kinds"
            :key="k.value"
            :class="{ active: kindFilter === k.value }"
            :aria-pressed="kindFilter === k.value"
            @click="setKind(k.value)"
          >{{ k.label }}</button>
        </div>
        <div class="toolbar-meta">
          <span class="legend" aria-hidden="true">
            <span class="legend-swatch family-v4" /> IPv4
            <span class="legend-swatch family-v6" /> IPv6
          </span>
          <p class="result-count" aria-live="polite">
            <template v-if="!loading">
              {{ fmt(filteredPeers.length) }} of {{ fmt(visiblePeers.length) }} networks
              <button v-if="locationFilter" class="chip-clear" @click="locationFilter = ''">
                {{ locationFilter }} <span aria-hidden="true">×</span><span class="sr-only">Clear location filter</span>
              </button>
            </template>
          </p>
        </div>
      </div>
      <p v-if="countryNote" class="search-note">{{ countryNote }}</p>

      <div class="table-wrap">
        <table class="table">
          <thead>
            <tr>
              <th class="col-network" :aria-sort="ariaSort('name')">
                <button class="sort" @click="sortBy('name')">Network <SortIcon :active="sortKey === 'name'" :dir="sortDir" /></button>
              </th>
              <th class="col-asn" :aria-sort="ariaSort('asn')">
                <button class="sort" @click="sortBy('asn')">ASN <SortIcon :active="sortKey === 'asn'" :dir="sortDir" /></button>
              </th>
              <th class="col-routes" :aria-sort="ariaSort('routes')">
                <button class="sort" @click="sortBy('routes')">Routes <SortIcon :active="sortKey === 'routes'" :dir="sortDir" /></button>
              </th>
              <th class="col-seen">Seen at</th>
              <th class="col-toggle"><span class="sr-only">Details</span></th>
            </tr>
          </thead>
          <tbody v-if="loading">
            <tr v-for="i in 8" :key="i" class="row-skeleton">
              <td colspan="5"><span class="skeleton-line skeleton" /></td>
            </tr>
          </tbody>
          <tbody v-else-if="filteredPeers.length === 0">
            <tr>
              <td colspan="5" class="empty">
                <p>{{ emptyMessage }}</p>
                <button class="btn" @click="clearFilters">Clear filters</button>
              </td>
            </tr>
          </tbody>
          <tbody v-else>
            <template v-for="peer in filteredPeers" :key="peer.asn">
              <tr :id="`AS${peer.asn}`" class="row" :class="{ open: expanded === peer.asn }" @click="toggle(peer.asn)">
                <td class="col-network">
                  <button
                    class="row-toggle"
                    :aria-expanded="expanded === peer.asn"
                    :aria-controls="`details-${peer.asn}`"
                    @click.stop="toggle(peer.asn)"
                  >
                    <span class="flag" aria-hidden="true">{{ showFlags ? countryFlag(peer.country) : '' }}</span>
                    <span class="network-name">{{ peer.label }}</span>
                  </button>
                  <span v-if="peer.private" class="badge badge-muted">private ASN</span>
                  <span class="asn-inline mono">AS{{ peer.asn }}</span>
                </td>
                <td class="col-asn mono">{{ peer.asn }}</td>
                <td class="col-routes">
                  <span class="mono">{{ fmt(peer.routes) }}</span>
                  <span
                    class="family-bar"
                    role="img"
                    :aria-label="`IPv4 ${fmt(peer.ipv4)}, IPv6 ${fmt(peer.ipv6)}`"
                    :title="`IPv4 ${fmt(peer.ipv4)} · IPv6 ${fmt(peer.ipv6)}`"
                  >
                    <span class="family-v4" :style="{ width: pct(peer.ipv4, peer.routes) }" />
                    <span class="family-v6" :style="{ width: pct(peer.ipv6, peer.routes) }" />
                  </span>
                </td>
                <td class="col-seen">
                  <span v-for="s in peer.seenAt" :key="s.name" class="tag" :class="`tag-${s.kind}`">{{ s.name }}</span>
                </td>
                <td class="col-toggle">
                  <svg class="chevron" aria-hidden="true" viewBox="0 0 20 20" width="16" height="16"><path fill="currentColor" d="M7.2 4.7a.75.75 0 0 1 1.06 0l4.77 4.77a.75.75 0 0 1 0 1.06l-4.77 4.77a.75.75 0 1 1-1.06-1.06L11.44 10 7.2 5.76a.75.75 0 0 1 0-1.06"/></svg>
                </td>
              </tr>
              <tr v-if="expanded === peer.asn" :id="`details-${peer.asn}`" class="details">
                <td colspan="5">
                  <div class="details-grid">
                    <div>
                      <h3>Routes</h3>
                      <p><span class="mono">{{ fmt(peer.ipv4) }}</span> IPv4 · <span class="mono">{{ fmt(peer.ipv6) }}</span> IPv6</p>
                      <p class="muted">
                        Country: {{ peer.country ? `${countryFlag(peer.country)} ${peer.country}` : 'unknown' }}
                        (most common among the prefixes it originates)
                      </p>
                    </div>
                    <div>
                      <h3>BGP sessions</h3>
                      <ul class="sessions">
                        <li v-for="s in peer.sessionDetails" :key="s.key">
                          <span class="tag" :class="`tag-${s.kind}`">{{ s.name }}</span>
                          <span>{{ s.router }}<template v-if="s.city"> · {{ s.city }}</template></span>
                          <span class="mono">{{ fmt(s.routes) }}</span>
                          <span class="muted">{{ s.how }}</span>
                        </li>
                      </ul>
                    </div>
                    <div>
                      <h3>Look up</h3>
                      <p class="links">
                        <a :href="`https://bgp.tools/as/${peer.asn}`" target="_blank" rel="noopener">bgp.tools</a>
                        <a :href="`https://www.peeringdb.com/asn/${peer.asn}`" target="_blank" rel="noopener">PeeringDB</a>
                        <a :href="`https://stat.ripe.net/AS${peer.asn}`" target="_blank" rel="noopener">RIPEstat</a>
                      </p>
                    </div>
                  </div>
                </td>
              </tr>
            </template>
          </tbody>
        </table>
      </div>
    </section>

    <section class="method">
      <details>
        <summary>How this page is built</summary>
        <p>
          BIRD routers stream their routes over BMP to
          <a href="https://github.com/nxthdr/risotto" target="_blank" rel="noopener">Risotto</a>, which
          forwards them to ClickHouse. ClickHouse keeps the latest version of each route
          (<code>bmp.rib</code>), and <code>bmp.rib_current</code> returns the routes the routers currently
          hold. A network is listed when it is the first AS of the path of at least one current route: the
          neighbor that sent it, directly or through an IXP route server. The data is public; run the same
          query yourself:
        </p>
        <div class="code-wrap">
          <button class="code-copy" @click="copyQuery">{{ copied ? 'Copied' : 'Copy' }}</button>
          <pre class="code"><code>{{ querySample }}</code></pre>
        </div>
      </details>
    </section>
  </main>

  <footer class="footer">
    <span>© nxthdr · data in the public domain</span>
    <span class="footer-links">
      <a href="https://nxthdr.dev" target="_blank" rel="noopener">nxthdr.dev</a>
      <a href="https://docs.nxthdr.dev" target="_blank" rel="noopener">Docs</a>
      <a href="https://github.com/nxthdr/peers" target="_blank" rel="noopener">Source</a>
    </span>
  </footer>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import AppHeader from './components/AppHeader.vue'
import SortIcon from './components/SortIcon.vue'
import { ENDPOINT, fetchCountries, fetchPeers, PEERS_SQL, type PeerRow } from './api'
import { isPrivateAsn, PRIVATE_ASN_NAMES, routerOf, sessionOf, type SessionKind } from './topology'

interface SessionDetail {
  key: string
  name: string
  kind: SessionKind
  router: string
  city: string
  how: string
  routes: number
}

interface Peer extends PeerRow {
  /** '' until the countries are loaded, or when unknown */
  country: string
  label: string
  private: boolean
  kinds: Set<SessionKind>
  seenAt: { name: string; kind: SessionKind }[]
  sessionDetails: SessionDetail[]
}

interface Location {
  name: string
  kind: SessionKind
  cities: string[]
  peers: number
  routes: number
}

type KindFilter = '' | 'ixp' | 'transit'
type SortKey = 'name' | 'asn' | 'routes'

const kinds = [
  { value: '', label: 'All' },
  { value: 'ixp', label: 'IXP' },
  { value: 'transit', label: 'Transit' },
] as const

const rows = ref<PeerRow[]>([])
const countries = ref(new Map<number, string>())
const countriesState = ref<'loading' | 'ready' | 'failed'>('loading')
const loading = ref(true)
const error = ref('')
const search = ref('')
const kindFilter = ref<KindFilter>('')
const locationFilter = ref('')
const sortKey = ref<SortKey>('routes')
const sortDir = ref<'asc' | 'desc'>('desc')
const expanded = ref<number | null>(null)
const copied = ref(false)

/** Data loaded without error: the figures can be shown */
const ready = computed(() => !loading.value && !error.value)

async function load() {
  loading.value = true
  error.value = ''
  countriesState.value = 'loading'
  // The countries come separately: the list does not wait for them
  fetchCountries()
    .then((c) => {
      countries.value = c
      countriesState.value = 'ready'
    })
    .catch(() => (countriesState.value = 'failed'))
  try {
    rows.value = await fetchPeers()
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e)
  } finally {
    loading.value = false
  }
}

// ---- State in the URL: ?q=&kind=&at=&sort=routes-desc#AS6939 ----
function readUrl() {
  const params = new URLSearchParams(location.search)
  search.value = params.get('q') ?? ''
  const kind = params.get('kind')
  if (kind === 'ixp' || kind === 'transit') kindFilter.value = kind
  locationFilter.value = params.get('at') ?? ''
  const [key, dir] = (params.get('sort') ?? '').split('-')
  if (key === 'name' || key === 'asn' || key === 'routes') sortKey.value = key
  if (dir === 'asc' || dir === 'desc') sortDir.value = dir
  const hash = /^#AS(\d+)$/i.exec(location.hash)
  expanded.value = hash ? Number(hash[1]) : null
}

function writeUrl() {
  const params = new URLSearchParams()
  if (search.value) params.set('q', search.value)
  if (kindFilter.value) params.set('kind', kindFilter.value)
  if (locationFilter.value) params.set('at', locationFilter.value)
  if (sortKey.value !== 'routes' || sortDir.value !== 'desc') params.set('sort', `${sortKey.value}-${sortDir.value}`)
  const query = params.toString()
  const hash = expanded.value !== null ? `#AS${expanded.value}` : ''
  history.replaceState(null, '', `${location.pathname}${query ? `?${query}` : ''}${hash}`)
}

watch([search, kindFilter, locationFilter, sortKey, sortDir, expanded], writeUrl)

onMounted(async () => {
  readUrl()
  await load()
  // Bring a linked network (#AS6939) into view once the list is there
  if (expanded.value !== null) {
    await nextTick()
    document.getElementById(`AS${expanded.value}`)?.scrollIntoView({ block: 'center' })
  }
})

const peers = computed<Peer[]>(() =>
  rows.value.map((r) => {
    const sessionDetails: SessionDetail[] = r.sessions
      .map(([routerAddr, neighbor, routes]) => {
        const s = sessionOf(neighbor)
        const router = routerOf(routerAddr)
        const direct = neighbor === r.asn
        return {
          key: `${routerAddr}-${neighbor}`,
          name: s.name,
          kind: s.kind,
          router: router.name,
          city: router.city,
          routes,
          how: direct
            ? s.kind === 'transit'
              ? 'direct session (upstream)'
              : 'direct session'
            : s.kind === 'ixp'
              ? `via route server AS${neighbor}`
              : `via AS${neighbor}`,
        }
      })
      .sort((a, b) => a.name.localeCompare(b.name) || a.city.localeCompare(b.city))
    const seen = new Map<string, SessionKind>()
    for (const s of sessionDetails) seen.set(s.name, s.kind)
    const priv = isPrivateAsn(r.asn)
    return {
      ...r,
      country: countries.value.get(r.asn) ?? '',
      label: r.name || PRIVATE_ASN_NAMES[r.asn] || (priv ? 'Private ASN' : `AS${r.asn}`),
      private: priv,
      kinds: new Set(sessionDetails.map((s) => s.kind)),
      seenAt: [...seen].map(([name, kind]) => ({ name, kind })),
      sessionDetails,
    }
  }),
)

// Networks seen only on internal sessions (nxthdr's own core) are not peers
const visiblePeers = computed(() => peers.value.filter((p) => [...p.kinds].some((k) => k !== 'internal')))

const totalRoutes = computed(() => visiblePeers.value.reduce((n, p) => n + p.routes, 0))

// One filter per IXP or transit provider: its cities, and the networks seen there
const locations = computed<Location[]>(() => {
  const m = new Map<string, { kind: SessionKind; cities: Set<string>; peers: number; routes: number }>()
  for (const p of visiblePeers.value) {
    for (const seen of p.seenAt) {
      if (seen.kind === 'internal') continue
      const loc = m.get(seen.name) ?? { kind: seen.kind, cities: new Set<string>(), peers: 0, routes: 0 }
      loc.peers += 1
      for (const s of p.sessionDetails) {
        if (s.name !== seen.name) continue
        loc.routes += s.routes
        if (s.city) loc.cities.add(s.city)
      }
      m.set(seen.name, loc)
    }
  }
  return [...m].map(([name, l]) => ({ name, kind: l.kind, cities: [...l.cities].sort(), peers: l.peers, routes: l.routes }))
})

// IXPs ranked by networks, transit providers by routes (each is one network)
const locationGroups = computed(() =>
  (
    [
      { kind: 'ixp', label: 'IXPs', by: (l: Location) => l.peers },
      { kind: 'transit', label: 'Transit', by: (l: Location) => l.routes },
      { kind: 'unknown', label: 'Other', by: (l: Location) => l.peers },
    ] as const
  )
    .map((g) => ({
      kind: g.kind,
      label: g.label,
      locations: locations.value.filter((l) => l.kind === g.kind).sort((a, b) => g.by(b) - g.by(a)),
    }))
    .filter((g) => g.locations.length > 0),
)

// Routers that sent routes from a peer (internal sessions left out)
const routers = computed(
  () => new Set(visiblePeers.value.flatMap((p) => p.sessionDetails.filter((s) => s.kind !== 'internal').map((s) => s.router))).size,
)

const cities = computed(() => [...new Set(locations.value.flatMap((l) => l.cities))])

// A location and a session type that cannot both match are never combined
function toggleLocation(loc: Location) {
  locationFilter.value = locationFilter.value === loc.name ? '' : loc.name
  if (locationFilter.value && kindFilter.value && kindFilter.value !== loc.kind) kindFilter.value = ''
}

function setKind(kind: KindFilter) {
  kindFilter.value = kind
  const loc = locations.value.find((l) => l.name === locationFilter.value)
  if (kind && loc && loc.kind !== kind) locationFilter.value = ''
}

function clearFilters() {
  search.value = ''
  kindFilter.value = ''
  locationFilter.value = ''
}

const query = computed(() => search.value.toLowerCase().replace(/^as(?=\d)/, ''))
const isCountryQuery = computed(() => /^[a-z]{2}$/.test(query.value))

const filteredPeers = computed(() => {
  const q = query.value
  const list = visiblePeers.value.filter((p) => {
    if (kindFilter.value && !p.kinds.has(kindFilter.value)) return false
    if (locationFilter.value && !p.seenAt.some((s) => s.name === locationFilter.value)) return false
    if (!q) return true
    return String(p.asn).startsWith(q) || p.label.toLowerCase().includes(q) || (isCountryQuery.value && p.country.toLowerCase() === q)
  })
  const dir = sortDir.value === 'asc' ? 1 : -1
  return list.sort((a, b) => {
    if (sortKey.value === 'name') return dir * a.label.localeCompare(b.label)
    if (sortKey.value === 'asn') return dir * (a.asn - b.asn)
    return dir * (a.routes - b.routes) || a.asn - b.asn
  })
})

const showFlags = computed(() => countriesState.value !== 'failed')

const countryNote = computed(() => {
  if (!isCountryQuery.value) return ''
  if (countriesState.value === 'loading') return 'Countries are still loading: country code matches will appear in a moment.'
  if (countriesState.value === 'failed') return 'Countries could not be loaded, so country codes match nothing right now.'
  return ''
})

const emptyMessage = computed(() => {
  const parts: string[] = []
  if (search.value) parts.push(`“${search.value}”`)
  if (locationFilter.value) parts.push(`at ${locationFilter.value}`)
  if (kindFilter.value) parts.push(`on ${kindFilter.value === 'ixp' ? 'IXP' : 'transit'} sessions`)
  return parts.length ? `No network matches ${parts.join(' ')}.` : 'No network to show.'
})

function sortBy(key: SortKey) {
  if (sortKey.value === key) sortDir.value = sortDir.value === 'asc' ? 'desc' : 'asc'
  else {
    sortKey.value = key
    sortDir.value = key === 'routes' ? 'desc' : 'asc'
  }
}

function ariaSort(key: SortKey) {
  if (sortKey.value !== key) return 'none'
  return sortDir.value === 'asc' ? 'ascending' : 'descending'
}

function toggle(asn: number) {
  expanded.value = expanded.value === asn ? null : asn
}

const nf = new Intl.NumberFormat('en-US')
const nfShort = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 })
const fmt = (n: number) => nf.format(n)
const fmtShort = (n: number) => nfShort.format(n)
const pct = (part: number, total: number) => `${total ? (100 * part) / total : 0}%`

/** Flag emoji of a country code; nothing when the country is unknown */
function countryFlag(code: string): string {
  if (!code || code.length !== 2) return ''
  return String.fromCodePoint(...[...code.toUpperCase()].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65))
}

// The exact query the page runs
const querySample = `curl '${ENDPOINT}' --data-binary @- <<'SQL'
${PEERS_SQL.trim()}
SQL`

async function copyQuery() {
  await navigator.clipboard.writeText(querySample)
  copied.value = true
  setTimeout(() => (copied.value = false), 2000)
}
</script>
