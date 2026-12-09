# hydra-euro

Modular (Eurorack-style) video-synthesis functions for [Hydra](https://hydra.ojack.xyz) (hydra-synth 1.4.0, WebGL1/regl), built as **composable chain elements**: every function is a native `src`, `coord`, `color`, `combine` or `combineCoord` that chains with `osc`, `noise`, `shape`, `modulate*`, `mult`, `add`, `layer` and `out`.

Sibling of [hydra-scan](../hydra-scan) (`hydra-scanimate.js`: scan-processor, slit-scan, beam and phosphor instruments). It follows that project's conventions:
- one loadable file of `setFunction` GLSL;
- plain-float arguments, with no function-valued defaults (they break setFunction compilation);
- one example per function;
- releases pinned by tag on jsDelivr.

## Use

```js
await loadScript('https://cdn.jsdelivr.net/gh/echophon/hydra-euro@v0.5.0/hydra-euro.js')
shape(100, 0, 1.5).fold(8, () => -time * 0.3).out()
```

Always load a **tagged** URL (`@vX.Y.Z`). jsDelivr serves a tag's file unchanged forever. Branch URLs (`@main`, or none) are cached for hours by jsDelivr and then by the browser, so after an update they can serve an older file that lacks newer functions. That shows up as `TypeError: ….key is not a function`. Check what you got with `hydraEuro.version`.

## Develop

```sh
node dev/serve.mjs          # → http://localhost:8788/  (every examples/*.js; ←/→ switch, c shows code)
```

The harness loads the local `hydra-euro.js` (no cache). Examples fall back to the jsDelivr URL in the editor.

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
| `.hv` / `.logic` | [overview](examples/hv.js) · [modes](examples/hv-modes.js) · [pair (chroma plane)](examples/hv-pair.js) · [logic modes](examples/logic-modes.js) · [with Hydra built-ins](examples/hv-hydra.js) |
| `.remap` / `.polar` | [overview](examples/remap.js) · [modes](examples/remap-modes.js) · [with Hydra built-ins](examples/remap-hydra.js) |
| `scanFilter` | [overview](examples/scan-filter.js) · [modes](examples/scan-filter-modes.js) · [with Hydra built-ins](examples/scan-filter-hydra.js) |
| `.ribbons` | [overview](examples/ribbons.js) · [modes](examples/ribbons-modes.js) · [with Hydra built-ins](examples/ribbons-hydra.js) |
| `.chromaKey` | [overview](examples/chroma-key.js) · [modes](examples/chroma-key-modes.js) |
| `.toYIQ` / `.fromYIQ` / `.iq` | [overview](examples/yiq.js) · [modes](examples/yiq-modes.js) · [with Hydra built-ins](examples/yiq-hydra.js) |
| `resetOsc` | [overview](examples/reset-osc.js) · [modes](examples/reset-osc-modes.js) · [with Hydra built-ins](examples/reset-osc-hydra.js) |
| `ramps` | [overview](examples/ramps.js) · [modes](examples/ramps-modes.js) · [with Hydra built-ins](examples/ramps-hydra.js) |
| `hydraEuro.scrolls` | [overview](examples/scrolls.js) · [modes](examples/scrolls-modes.js) · [with Hydra built-ins](examples/scrolls-hydra.js) |
| `.lumaHue` | [overview](examples/luma-hue.js) · [modes](examples/luma-hue-modes.js) · [with Hydra built-ins](examples/luma-hue-hydra.js) |
| `.compose` | [overview](examples/compose.js) · [modes](examples/compose-modes.js) · [with Hydra built-ins](examples/compose-hydra.js) |
| `.bits` / `.alu` | [overview](examples/bits.js) · [modes](examples/bits-modes.js) · [with Hydra built-ins](examples/bits-hydra.js) |
| `.wrapShift` / `.wrapShiftBy` | [overview](examples/wrap-shift.js) · [modes](examples/wrap-shift-modes.js) · [with Hydra built-ins](examples/wrap-shift-hydra.js) |
| `.lineScramble` / `.lineScrambleColor` | [overview](examples/line-scramble.js) · [modes](examples/line-scramble-modes.js) · [with Hydra built-ins](examples/line-scramble-hydra.js) |
| `.waveshape` | [overview](examples/waveshape.js) · [modes](examples/waveshape-modes.js) · [with Hydra built-ins](examples/waveshape-hydra.js) |
| `howlround` | [overview](examples/howlround.js) · [modes](examples/howlround-modes.js) · [with Hydra built-ins](examples/howlround-hydra.js) |
| `scanEnhance` | [overview](examples/scan-enhance.js) · [modes](examples/scan-enhance-modes.js) · [with Hydra built-ins](examples/scan-enhance-hydra.js) |
| `.procBy` | [overview](examples/proc-by.js) · [modes](examples/proc-by-modes.js) · [with Hydra built-ins](examples/proc-by-hydra.js) |
| `meshWarp` | [overview](examples/mesh-warp.js) · [modes](examples/mesh-warp-modes.js) · [with Hydra built-ins](examples/mesh-warp-hydra.js) |
| `hydraEuro.accum` | [overview](examples/accum.js) · [modes](examples/accum-modes.js) · [with Hydra built-ins](examples/accum-hydra.js) |
| `.lumaHueBy` | [overview](examples/luma-hue-by.js) · [modes](examples/luma-hue-by-modes.js) · [with Hydra built-ins](examples/luma-hue-by-hydra.js) |
| `.chromaKeyBy` | [overview](examples/chroma-key-by.js) · [modes](examples/chroma-key-by-modes.js) · [with Hydra built-ins](examples/chroma-key-by-hydra.js) |
| `.dither` | [overview](examples/dither.js) · [modes](examples/dither-modes.js) · [with Hydra built-ins](examples/dither-hydra.js) |
| `phaser` | [overview](examples/phaser.js) · [modes](examples/phaser-modes.js) · [with Hydra built-ins](examples/phaser-hydra.js) |
| `.foldChain` | [overview](examples/fold-chain.js) · [modes](examples/fold-chain-modes.js) · [with Hydra built-ins](examples/fold-chain-hydra.js) |
| `.foldMix` | [overview](examples/fold-mix.js) · [modes](examples/fold-mix-modes.js) · [with Hydra built-ins](examples/fold-mix-hydra.js) |

## Research

Local only: `research/` is in `.gitignore`.

- `research/notes/`: modular video-synthesis modules read as signal operators, mapped to Hydra types, with a ranked shortlist and UNTESTED GLSL sketches.

## Design rules (from the research)

- **Coordinates are signals.** A video synth's H/V ramps carry screen position as a voltage (0.5 V = centre), and that range maps one to one onto Hydra's 0–1 colour.
- **Per-pixel control needs a `combine` twin.** Hydra float arguments update once per frame; patch cables change per pixel. Any operator whose control matters per pixel ships as `.op(x)` (`color`) plus `.opBy(chain, depth)` (`combine`).
- Tested on hydra-synth 1.4.0:
  - `combine` inputs can't be omitted;
  - a `src` can take a `vec4` chain input;
  - `_st.y` is 0 at the **top** of the screen, so scan lines count down from `_st.y = 0`;
  - combine functions such as `mult`/`add` take a chain, not a number: `.mult(0.5)` throws "Arguments must be a texture or GlslSource" (use `.color(.5, .5, .5)`);
  - aspect: `gradient().scale(1, () => height / width, 1)` makes a square ramp pair on a wide frame;
  - `add()` sums alpha too: `solid(…).add(noise().color(r, g, b))` has alpha 2, which halves a key's effect. Pass 0 as `color()`'s alpha;
  - `ribbons` codes every pixel, and only its alpha marks the lo…hi window, so composite it with `layer()`, not `add()`;
  - `scroll*()` and `repeat*()` wrap coordinates with `fract()`, but `scale()` and `rotate()` don't. So ramps' mirror and blank edges are reached through its own `x, y` offsets or after `.scale()`/`.rotate()`, never after `.scroll()`;
  - a raw `texture2D` read of an output **clamps** at the edges; `src()` wraps only because it applies `fract()`. Sampler functions here choose explicitly: `meshWarp` and `howlround` wrap like `src()`, `scanFilter`/`scanEnhance` treat off-frame as black blanking;
  - a chain passed where a float argument is expected fails silently (the output just stops updating), for built-ins too: `osc(solid(10))`. Per-pixel control goes through a `…By` combine twin;
  - `kaleid()` folds around the top-left corner without re-centring, so a sparse, centred source (a `howlround` fan) can come out black; space-filling sources are fine.
- **Composition is premultiplied on black.** `compose` treats its inputs as straight colour and outputs the composite over black with alpha = coverage. Hard alpha keys (`.key(…, 64)`) recompose cleanly, in nests and in feedback; luma keys re-key by brightness each pass.
- **Feedback stability.** Any gain inside a loop compounds: `scanEnhance`'s peaking needs (1 + ring)·(1 − new-input share) < 1; `howlround`'s total gain is inject·(1 − decay^taps)/(1 − decay). Clip with a max (`.logic(…, 2)`) rather than `.add()` to insert a figure without piling up to white.
- **Ordered dither freezes in feedback.** A fixed threshold pattern can't decay a pixel below its level, so `.dither()` inside a loop locks into a static pattern: dither after the loop, not inside it.
- **Speeds that change need an integral.** `() => time * speed()` jumps whenever `speed` changes; `hydraEuro.accum(speed)` integrates once per frame.

## Plan (ranked shortlist from the note)

1. ✅ `.fold(freq, phase, spread)` + `.foldBy(cv, depth, freq, fm, spread)`: the frequency doubler in closed form ([example](examples/fold.js))
2. ✅ `scanOsc(freq, lines, lock, shape, fps)`: sync-locked oscillators, free / H-locked / V-locked; the crawl is exact in JS ([example](examples/scan-osc.js))
3. ✅ `.key(th, gain, outline)` + `.keyBy(cv, th, gain, depth, outline)`: linear soft key; the fill is left to `mask`/`layer` ([example](examples/key.js))
4. ✅ `.hv(mode, curve)` + `.logic(chain, mode)`: analog logic, AND/OR/XOR/avg ([example](examples/hv.js))
5. ✅ `.remap(coords, amount)` + `.polar(dir, cx, cy)`: colour → absolute coordinates; cartesian ↔ polar ([example](examples/remap.js))
6. ✅ `scanFilter(tex, width, depth, edge, dry, taps, vertical)`: causal filter along the scan line: smear, edges, Mackie lines ([example](examples/scan-filter.js))
7. ✅ `.ribbons(lo, hi, rot, soft)`: 3-bit band coding, R/G/B = bits, window key → alpha ([example](examples/ribbons.js))
8. ✅ `.chromaKey(i0, q0, size, fringe)` + `hydraEuro.iqOf(r, g, b)`: Hydra's first chroma key ([example](examples/chroma-key.js))
9. ✅ `.toYIQ()` / `.fromYIQ()` / `.iq(turn, sat, di, dq)`: luma-exact hue rotation and saturation ([example](examples/yiq.js))
10. ✅ `resetOsc(tex, freq, th, taps, shape, gate)`: an oscillator reset by an image's rising edges, with gate mode ([example](examples/reset-osc.js))
11. ✅ `ramps(mirror, curve, angle, edge, x, y)`: H/V/angled ramps with a scroll generator's wrap / mirror / blank edges ([example](examples/ramps.js) · [modes](examples/ramps-modes.js) · [with Hydra built-ins](examples/ramps-hydra.js))
12. ✅ `hydraEuro.scrolls(mode, speed, depth)`: scroll-generator motion paths as per-frame `{x, y}` functions ([example](examples/scrolls.js) · [all modes](examples/scrolls-modes.js) · [with Hydra built-ins](examples/scrolls-hydra.js))

### v0.4.0 (second research note: compositing, 3-bit logic, line effects)

13. ✅ `.lumaHue(hue, spread, sat, colorize)`: luma-to-hue colorizer, luma-exact; extends `.iq` ([example](examples/luma-hue.js))
14. ✅ `.compose(B, mode, key)`: all 12 Porter-Duff modes with luma or alpha keys; Hydra had `layer` and `mask` ([example](examples/compose.js))
15. ✅ `.bits(order, op, mask)` + `.alu(B, op)`: 3-bit digitizer with bit reordering and masks; 3-bit ALU between chains ([example](examples/bits.js))
16. ✅ `.wrapShift(shift, logic)` + `.wrapShiftBy(cv, shift, depth, logic)`: the wrap-around value operator, comparators and their AND/OR/XOR ([example](examples/wrap-shift.js))
17. ✅ `.lineScramble(mode, depth, decode, seed, lines)` + `.lineScrambleColor(…)`: per-line hashed cut-and-rotate, shear and line delay, with a matching colour error ([example](examples/line-scramble.js))
18. ✅ `.waveshape(mode, gain)`: sine/antisine, exp/log, trapezoid/antitrapezoid, asymmetric fold, curve ([example](examples/waveshape.js))
19. ✅ `howlround(tex, zoom, decay, inject, drift, shift, taps, lines)`: line-to-line feedback within a frame ([example](examples/howlround.js))
20. ✅ `scanEnhance(tex, enhance, ring, bias, smear, blowout, width, taps)`: overdriven enhancer: peaking, drive, soft clip, streaking highlights; extends `scanFilter` ([example](examples/scan-enhance.js))
21. ✅ `.procBy(cv, contrast, bright, hue, sat)`: proc amp with per-pixel control voltages ([example](examples/proc-by.js))
22. ✅ `meshWarp(tex, disp, amount, res)`: piecewise-linear vertex-mesh warp ([example](examples/mesh-warp.js))
23. ✅ `hydraEuro.accum(rate, wrap)`: per-frame integrator, so modulated speeds don't jump ([example](examples/accum.js))
24. ✅ `.logic` modes 4 (biased difference) and 5 (fixed mixes) ([example](examples/logic-modes.js))

### v0.5.0 (per-pixel twins, chroma-plane shapes, dither, delay lines, fold cascades)

25. ✅ `.lumaHueBy(cv, depth, spread, sat)`: `lumaHue` with the hue angle set per pixel by the cv chain's luma ([example](examples/luma-hue-by.js))
26. ✅ `.chromaKeyBy(cv, depth, size, fringe)`: `chromaKey` with the key colour set per pixel by `cv.rg`, so a wipe or shape sweeps the keyed colour; the window's shape is still an open question in the notes ([example](examples/chroma-key-by.js))
27. ✅ `.hv(mode, curve, pair)`: `pair` picks the inputs (0 r, g · 1 g, b · 2 r, b); `.toYIQ().hv(…, 1)` cuts shapes out of the chroma plane ([example](examples/hv-pair.js))
28. ✅ `.dither(levels, size, mode)`: ordered Bayer dither in screen pixels, 4×4 / 8×8 / 2×2 matrices ([example](examples/dither.js))
29. ✅ `phaser(tex, yPhase, iPhase, qPhase, yDisp, iDisp, qDisp, flip)`: per-channel horizontal delay line in YIQ, each channel delayed by its own phase + disp·its own value; flip inverts Y/I/Q before the delay ([example](examples/phaser.js))
30. ✅ `.foldChain(freq, phase, route, stages)`: 1–6 doublers with phase routed (+/−/off) before each stage, one base-3 digit per stage (243 routings for 5 stages; the 6-stage variant rests on an unpublished manual) ([example](examples/fold-chain.js))
31. ✅ `.foldMix(B, stages, mode, centre)`: rectifier → mixer cascade with chain B mixed in (avg / add / sub) between stages, so fold boundaries follow the picture; the hardware's rectifier centre is unknown, so it is an argument ([example](examples/fold-mix.js))
