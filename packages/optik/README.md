# optik-sol

A mobile web debugging console. One `<script>` tag, no server, no runtime dependencies.

English | [简体中文](https://github.com/Moresyl/optik-sol/blob/main/README.zh-CN.md)

```html
<script src="https://unpkg.com/optik-sol@0.5.1"></script>
```

```bash
npm i optik-sol@0.5.1
```

```ts
import { mount } from 'optik-sol';

if (import.meta.env.DEV) {
  mount();
}
```

Console, Network, Elements, Storage and Environment panels, in a single file of roughly 84 KB gzipped for the current build. Recording starts the moment the script executes, and `destroy()` restores every hook it installed. Network captures can be copied as a safe-mode HAR 1.2 archive with credentials redacted and payload bodies omitted by default.

[Try the live debugger](https://moresyl.github.io/optik-sol/en/)

Collapse the sidebar or maximize the panel on desktop. On phones, swipe the tab strip to switch tools. The console renders at most 80 rows per page and searches and copies across all matching entries. In Network, combine a method, status code and URL fragment, sort by duration or response size, then copy the filtered requests as HAR.

## Compatibility

The supported baseline is modern evergreen browsers, iOS 15+ and Android 10+. The package exposes ESM for bundlers and a browser-safe global IIFE for a direct `<script>` tag; no server or runtime dependency is required.

> Do not mount unconditionally in production: the panel reads request headers, request bodies and local storage, and is reachable by any script on the page.

Usage, API, development notes and the security policy are in the [GitHub repository](https://github.com/Moresyl/optik-sol#readme).

MIT
