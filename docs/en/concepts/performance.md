# Performance Boundaries

Optik is designed to collect useful evidence without becoming the incident.

| Resource | Default bound | Why |
| --- | ---: | --- |
| Logs | 5,000 entries | Predictable memory in long sessions |
| Network records | 1,000 entries | Bound waterfall and body retention |
| Long tasks | 200 entries | Keep evidence without polling the event loop |
| One body | 512 KiB | Avoid blocking on large clones |
| JSON parsing | 1 MiB | Keep the debugger from stalling the page |
| Expand all | 500 nodes / 12 levels | Bound DOM and recursion |

Objects are shallow-mirrored at capture time and expanded only on demand. Lists use ring buffers and pagination; structured code renders by page. Closing the panel disconnects layout observers so detached DOM is not retained.

When measuring page performance, compare identical “unmounted” and “mounted” configurations. The debugger adds some serialization, DOM, and observer work; it is evidence tooling, not a production performance baseline.

## Reproduce the console benchmark

The console opens on the latest page and renders up to 80 rows. Browsing older messages pauses follow mode. Search and selection operate across all retained entries.

Run `pnpm build` at the repository root and open your local copy of [scripts/bench-console.html](https://github.com/Moresyl/optik-sol/blob/main/scripts/bench-console.html) in a visible tab. The page ingests 5,000 distinct messages and opens and closes the console five times. It reports each time from `show('console')` through forced synchronous layout, the median, and the shadow tree element count. Ingestion, painting and time between frames are excluded.

Compare builds on the same device with the same browser, viewport and benchmark file. Rebuild and reload between runs.

## Large-list fallback

Network, Console, Storage, and Elements rows use `content-visibility: auto` with `contain-intrinsic-size` for off-screen sizing. Older WebViews simply ignore unsupported declarations, keeping the full list content and functionality intact.
