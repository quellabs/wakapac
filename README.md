## WakaPAC

[![License: MIT](https://img.shields.io/github/license/quellabs/wakapac)](LICENSE)
[![Tests](https://github.com/quellabs/wakapac/actions/workflows/test.yml/badge.svg)](https://github.com/quellabs/wakapac/actions/workflows/test.yml)
[![jsDelivr hits](https://img.shields.io/jsdelivr/gh/hm/quellabs/wakapac)](https://www.jsdelivr.com/package/gh/quellabs/wakapac)

A compact reactive UI runtime with a desktop-style event pipeline — delivered as a single drop-in script. No build tools, no CLI, no node_modules.

**~31KB gzipped** (~100KB minified) · zero dependencies · works with any browser that supports `Proxy` (all evergreen browsers)

## Why WakaPAC?

Most reactive libraries stop at data binding. WakaPAC routes **all interaction through a centralized message pipeline**, inspired by desktop UI frameworks.
Instead of scattering event listeners, timers, and gesture logic across your code, everything flows through a single `msgProc` handler with normalized events.
You get reactive DOM updates *and* predictable interaction logic in one lightweight runtime.

## Quick Start

``` html
<script src="https://cdn.jsdelivr.net/gh/quellabs/wakapac@main/wakapac.min.js"></script>

<div id="app">
  <h1>Hello {{ name }}</h1>
  <input data-pac-bind="value: name">
  <button data-pac-bind="click: reset">Reset</button>
</div>

<script>
wakaPAC('#app', {
  name: 'World',

  reset() {
    this.name = 'World';
  },

  // Every click, key, timer, and gesture in the container also flows
  // through here first, Win32-style, if you need to intercept it.
  msgProc(event) {
    if (event.message === wakaPAC.MSG_KEYUP && event.wParam === wakaPAC.VK_ESCAPE) {
      this.reset();
    }
  }
});
</script>
```

Two-way binding, reactive updates, and every interaction routed through one predictable handler.

## Features

**🛠️ Core**
- Centralized message pipeline for all UI and system events
- Reactive bindings, computed properties, watchers, deep reactive objects and arrays
- Parent–child component messaging

**🖱️ Interaction**
- Mouse, keyboard, timers, gestures, clipboard, HTML5 drag & drop — all normalized through `msgProc`

**🎨 Canvas**
- Win32-style paint cycle with dirty rect accumulation and automatic clipping
- Metafile API: display list recording, playback, and hit testing

**📦 Units** — optional utility libraries callable from templates and component methods:
Stdlib (built-in), Math, StringUtils, DateUtils, NumberUtils, TypeUtils, CollectionUtils, PhpUtils, RegexUtils, EscapeUtils, ColorUtils. No need to pull in micro-libraries for basic tasks — everything's built-in and callable directly from templates.

## Plugins

Optional, drop-in scripts that extend WakaPAC's message pipeline into specific domains. Full details for each: **[wakapac.com/docs](https://www.wakapac.com/docs)**

**Graphics & Canvas**
- **WakaCanvas** — Win32-style GDI drawing API: pens, brushes, and drawing primitives, plus a MetaFile API for recording, replaying, and hit-testing display lists
- **WakaChart** — pie, bar, line, and sparkline charts rendered onto WakaPAC canvas components via the metafile/display list API
- **WakaD3D** — WebGL/WebGL2 support for 3D/GPU-accelerated canvas drawing, with automatic context-loss recovery
- **WakaDDraw** — DirectDraw-inspired blitter: low-level pixel transfer plus a higher-level sprite/z-order/dirty-rect scene system, with a scrolling tilemap renderer
- **WakaDSound** — DirectSound-inspired audio: static and streaming buffers, 3D positional audio, waveform analysis, and playback/stream-health messages

**Data & Forms**
- **WakaStore** — shared reactive state across components, with server sync via polling, WebSocket, and HTTP push
- **WakaForm** — reactive form state and field-level validation with composable rules
- **WakaMask** — live input masking (phone numbers, dates, custom codes) driven by a token pattern, running entirely on WakaPAC's message pipeline
- **WakaSync** — full-featured HTTP client with request grouping, cancellation, retries, and interceptors

WakaSync's HTTP message constants (`MSG_HTTP_SUCCESS`, `MSG_HTTP_ERROR`, and
`MSG_HTTP_ABORT`) are available on both `WakaSync` and `wakaSync` before plugin
installation. After `wakaPAC.use(wakaSync)`, component-bound `this._http` request
methods return a numeric request ID, with results delivered through `msgProc`
and the ID in `event.wParam`. Standalone `wakaSync` request methods return
Promises instead. When the server answers with an error status, the parsed
response body is in `event.detail.data` of `MSG_HTTP_ERROR` (and in `error.data`
for a rejected Promise), so a JSON error message can be shown as sent.

Plugin message IDs use offsets from `MSG_PLUGIN`, reserving separate ranges for
unrelated events. Plugins read `wakaPAC.MSG_PLUGIN` when loaded, using the standard
`0x2000` base when loaded standalone. WakaD3D is the exception: it cannot operate
without wakaPAC, so wakaPAC must be loaded first.

| Events | Offsets from `MSG_PLUGIN` |
| --- | --- |
| Routing | `0x000`–`0x001` |
| Video, Vimeo, YouTube | `0x100`–`0x10C` |
| HTTP | `0x200`–`0x202` |
| LightGallery | `0x300`–`0x307` |
| Mask | `0x400`–`0x401` |
| CKEditor 4/5, TinyMCE, Jodit | `0x500`–`0x501` |
| ColorPicker | `0x600` |
| Canvas | `0x700`–`0x701` |
| DSound | `0x800`–`0x80C` |
| D3D | `0x900`–`0x903` |

Equivalent video events share IDs across video plugins by design; equivalent
editor events also share IDs across editor plugins. Mask, editor, and ColorPicker
IDs have changed to remove collisions. Canvas and DSound IDs have moved from
fixed values (`0xC001`–`0xC002` and `0xD001`–`0xD00E`) into the `MSG_PLUGIN` range. Use the exported `MSG_*` constants instead
of numeric literals, and update source and minified plugin bundles together.

**Navigation & Sensors**
- **WakaRoute** — client-side router delivering navigation events through `msgProc`
- **WakaMotion** — device motion and orientation sensors as reactive properties

**Media Embeds**
- **WakaCKEditor** — bridges CKEditor 4 into WakaPAC, with content synced to `abstraction.value` and back to the textarea on form submit
- **WakaVideo** — bridges native `<video>` elements: playback control, volume, seek, playback rate, programmatic cues, and canvas frame capture
- **WakaYouTube** — bridges the YouTube IFrame API: playback control, volume, seek, and mute
- **WakaVimeo** — bridges the Vimeo Player SDK: playback control, volume, seek, mute, and playback rate (PRO/Business)
- **WakaLightGallery** — bridges lightGallery v2, exposing the full gallery lifecycle as `msgProc` messages, with sub-plugin support (zoom, thumbnails, autoplay, etc.)

## Documentation

Full docs, guides, and API reference: **[wakapac.com/docs](https://www.wakapac.com/docs)**

## License

MIT
