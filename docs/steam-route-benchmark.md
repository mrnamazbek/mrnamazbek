# Steam reconciliation benchmark

The two Next.js 16.5.1 handlers return the same summary for identical synthetic Steam catalog snapshots. The parity check covers initial drift, a clean replay, blocked duplicate IDs, and invalid parameters.

## Local results

Measured on Apple M3 (macOS ARM64), Node 24.22.3 and Go 1.27.5. Both handlers ran behind one standard production `next start` listener with the Go route experiment enabled. The client ran on the same machine and consumed the full HTTP response. Measurements include the Next.js routing and local transport.

Each run used 80 warm-up requests per handler and workload, then four alternating batches of 200 requests per handler at concurrency 8. The table gives the median of each metric across three runs at the default runtime settings.

| Rows per snapshot | Handler | p50 (ms) | p95 (ms) | p99 (ms) | Requests/s |
| ---: | --- | ---: | ---: | ---: | ---: |
| 4 | TypeScript | 2.07 | 4.03 | 5.92 | 3,393.21 |
| 4 | Go | 0.74 | 2.19 | 3.57 | 8,019.51 |
| 10,000 | TypeScript | 20.52 | 23.19 | 29.05 | 369.83 |
| 10,000 | Go | 2.65 | 4.65 | 6.75 | 2,718.49 |

## Reproducing locally

Install project dependencies and have Go 1.24 or later on `PATH`. Use two terminals.

```sh
STEAM_GO_ROUTES=1 npm run build
STEAM_GO_ROUTES=1 STEAM_BENCHMARK=1 npm run start -- --hostname 127.0.0.1 --port 4195
```

```sh
node scripts/benchmark-steam-reconciliation.mjs 4195
```

The benchmark targets loopback. Hosted Preview serves the four-row samples. The 10,000-row workload requires the explicit `STEAM_BENCHMARK` runtime flag.

On Vercel, set `STEAM_GO_ROUTES=1` and `NEXT_ENABLE_ADAPTER=1` for both build and runtime on the Preview deployment. The adapter uses the root `go.mod` to provision the Go toolchain.
