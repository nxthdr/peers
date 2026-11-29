# peers

The networks that send routes to [AS215011](https://nxthdr.dev) (nxthdr), live from its BGP routing state.

BIRD routers stream their routes over BMP to [Risotto](https://github.com/nxthdr/risotto), which forwards them to ClickHouse, where the routing state is rebuilt (`bmp.rib`, see Risotto's `integration/state_views.py`). The page queries `bmp.rib_current` through the public, read-only ClickHouse endpoint (`https://clickhouse.nxthdr.dev`, user `read`): a network is listed when it is the first AS of the path of at least one current, post-policy route, received directly or through an IXP route server.

- `src/api.ts`: the queries (networks with their routes per BGP session, their country, the time of the latest BMP message)
- `src/topology.ts`: labels of the BMP routers (name, city) and BGP sessions (IXP, transit); unknown ones are shown with their raw address or ASN

## Development

```sh
npm install
npm run dev        # http://localhost:5173
npm run build      # type check and production build (dist/)
npm run lint
```

The Docker image (`docker/Dockerfile`) serves the build with Caddy.
