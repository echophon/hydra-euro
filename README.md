# hydra-lzx

LZX Industries–inspired functions for [Hydra](https://hydra.ojack.xyz) (hydra-synth 1.4.0, WebGL1/regl), built as **composable chain elements**: every function is a native `src`, `coord`, `color`, `combine` or `combineCoord` that chains with `osc`, `noise`, `shape`, `modulate*`, `mult`, `add`, `layer` and `out`.

Sibling of [hydra-scan](../hydra-scan) (`hydra-scanimate.js`: scan-processor, slit-scan, beam and phosphor instruments). It follows that project's conventions:
- one loadable file of `setFunction` GLSL;
- plain-float arguments, with no function-valued defaults (they break setFunction compilation);
- one example per function;
- releases pinned by tag on jsDelivr.

## Use

```js
await loadScript('https://cdn.jsdelivr.net/gh/echophon/hydra-lzx@v0.2.0/hydra-lzx.js')
shape(100, 0, 1.5).fold(8, () => -time * 0.3).out()
```

Always load a **tagged** URL (`@vX.Y.Z`). jsDelivr serves a tag's file unchanged forever. Branch URLs (`@main`, or none) are cached for hours by jsDelivr and then by the browser, so after an update they can serve an older file that lacks newer functions. That shows up as `TypeError: ….key is not a function`. Check what you got with `hydraLzx.version`.

## Develop

```sh
node dev/serve.mjs          # → http://localhost:8788/  (every examples/*.js; ←/→ switch, c shows code)
```

The harness loads the local `hydra-lzx.js` (no cache). Examples fall back to the jsDelivr URL in the editor.

## Examples

Each example uses all four outputs (o0–o3), and its header comment says what each one shows. Run `node dev/serve.mjs` and step through them at http://localhost:8788/. In the editor, the examples load the tagged release.

- **overview:** the function at work.
- **modes:** each parameter swept on its own.
- **with Hydra built-ins:** the function chained before, after and inside built-in functions, including feedback.

| Function | Examples |
|---|---|
| `.fold` / `.foldBy` | [overview](examples/fold.js) · [modes](examples/fold-modes.js) · [with Hydra built-ins](examples/fold-hydra.js) |
| `scanOsc` | [overview](examples/scan-osc.js) · [modes](examples/scan-osc-modes.js) · [with Hydra built-ins](examples/scan-osc-hydra.js) |
| `.key` / `.keyBy` | [overview](examples/key.js) · [modes](examples/key-modes.js) · [with Hydra built-ins](examples/key-hydra.js) |
| `.hv` / `.logic` | [overview](examples/hv.js) · [modes](examples/hv-modes.js) · [logic modes](examples/logic-modes.js) · [with Hydra built-ins](examples/hv-hydra.js) |
| `.remap` / `.polar` | [overview](examples/remap.js) · [modes](examples/remap-modes.js) · [with Hydra built-ins](examples/remap-hydra.js) |
| `scanFilter` | [overview](examples/scan-filter.js) · [modes](examples/scan-filter-modes.js) · [with Hydra built-ins](examples/scan-filter-hydra.js) |
| `.ribbons` | [overview](examples/ribbons.js) · [modes](examples/ribbons-modes.js) · [with Hydra built-ins](examples/ribbons-hydra.js) |
| `.chromaKey` | [overview](examples/chroma-key.js) · [modes](examples/chroma-key-modes.js) |
| `.toYIQ` / `.fromYIQ` / `.iq` | [overview](examples/yiq.js) · [modes](examples/yiq-modes.js) · [with Hydra built-ins](examples/yiq-hydra.js) |
| `resetOsc` | [overview](examples/reset-osc.js) · [modes](examples/reset-osc-modes.js) · [with Hydra built-ins](examples/reset-osc-hydra.js) |
| `ramps` | [overview](examples/ramps.js) · [modes](examples/ramps-modes.js) · [with Hydra built-ins](examples/ramps-hydra.js) |
| `hydraLzx.scrolls` | [overview](examples/scrolls.js) · [modes](examples/scrolls-modes.js) · [with Hydra built-ins](examples/scrolls-hydra.js) |

## Research

Local only: `research/` is in `.gitignore`.

- [`research/notes/01-lzx-industries.md`](research/notes/01-lzx-industries.md): LZX's modules (Visual Cortex, Expedition, Gen3, Videomancer SDK) read as signal operators, mapped to Hydra types, with a ranked shortlist and UNTESTED GLSL sketches.

## Design rules (from the research)

- **Coordinates are signals.** LZX's H/V ramps carry screen position as a voltage (0.5 V = centre), and that range maps one to one onto Hydra's 0–1 colour.
- **Per-pixel control needs a `combine` twin.** Hydra float arguments update once per frame; LZX patch cables change per pixel. Any operator whose control matters per pixel ships as `.op(x)` (`color`) plus `.opBy(chain, depth)` (`combine`).
- Tested on hydra-synth 1.4.0:
  - `combine` inputs can't be omitted;
  - a `src` can take a `vec4` chain input;
  - `_st.y` is 0 at the **top** of the screen, so scan lines count down from `_st.y = 0`;
  - combine functions such as `mult`/`add` take a chain, not a number: `.mult(0.5)` throws "Arguments must be a texture or GlslSource" (use `.color(.5, .5, .5)`);
  - aspect: `gradient().scale(1, () => height / width, 1)` makes a square ramp pair on a wide frame;
  - `add()` sums alpha too: `solid(…).add(noise().color(r, g, b))` has alpha 2, which halves a key's effect. Pass 0 as `color()`'s alpha;
  - `ribbons` codes every pixel, and only its alpha marks the lo…hi window, so composite it with `layer()`, not `add()`;
  - `scroll*()` and `repeat*()` wrap coordinates with `fract()`, but `scale()` and `rotate()` don't. So ramps' mirror and blank edges are reached through its own `x, y` offsets or after `.scale()`/`.rotate()`, never after `.scroll()`.

## Plan (ranked shortlist from the note)

1. ✅ `.fold(freq, phase, spread)` + `.foldBy(cv, depth, freq, fm, spread)`: the frequency doubler in closed form ([example](examples/fold.js))
2. ✅ `scanOsc(freq, lines, lock, shape, fps)`: sync-locked oscillators, free / H-locked / V-locked; the crawl is exact in JS ([example](examples/scan-osc.js))
3. ✅ `.key(th, gain, outline)` + `.keyBy(cv, th, gain, depth, outline)`: Doorway soft key; the fill is left to `mask`/`layer` ([example](examples/key.js))
4. ✅ `.hv(mode, curve)` + `.logic(chain, mode)`: DSG3 analog logic, AND/OR/XOR/avg ([example](examples/hv.js))
5. ✅ `.remap(coords, amount)` + `.polar(dir, cx, cy)`: colour → absolute coordinates; cartesian ↔ polar ([example](examples/remap.js))
6. ✅ `scanFilter(tex, width, depth, edge, dry, taps, vertical)`: causal filter along the scan line: smear, edges, Mackie lines ([example](examples/scan-filter.js))
7. ✅ `.ribbons(lo, hi, rot, soft)`: 3-bit band coding, R/G/B = bits, window key → alpha ([example](examples/ribbons.js))
8. ✅ `.chromaKey(i0, q0, size, fringe)` + `hydraLzx.iqOf(r, g, b)`: Hydra's first chroma key ([example](examples/chroma-key.js))
9. ✅ `.toYIQ()` / `.fromYIQ()` / `.iq(turn, sat, di, dq)`: luma-exact hue rotation and saturation ([example](examples/yiq.js))
10. ✅ `resetOsc(tex, freq, th, taps, shape, gate)`: an oscillator reset by an image's rising edges, with gate mode ([example](examples/reset-osc.js))
11. ✅ `ramps(mirror, curve, angle, edge, x, y)`: H/V/angled ramps with Scrolls' wrap / mirror / blank edges ([example](examples/ramps.js) · [modes](examples/ramps-modes.js) · [with Hydra built-ins](examples/ramps-hydra.js))
12. ✅ `hydraLzx.scrolls(mode, speed, depth)`: Scrolls' motion paths as per-frame `{x, y}` functions ([example](examples/scrolls.js) · [all modes](examples/scrolls-modes.js) · [with Hydra built-ins](examples/scrolls-hydra.js))
