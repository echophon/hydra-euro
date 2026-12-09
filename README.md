# hydra-euro

Modular (Eurorack-style) video-synthesis operators for [Hydra](https://hydra.ojack.xyz) (hydra-synth 1.4.0), built as **composable chain elements**. The modular idea is that everything is a voltage, coordinates included (a ramp at 0.5 V is the screen centre); in Hydra a colour value 0–1 plays the role of 0–1 V. Every function is a native `src`, `coord`, `color`, `combine` or `combineCoord` that chains with Hydra's built-ins.

Sibling of [hydra-scan](https://github.com/echophon/hydra-scan) (scan-processor, beam and phosphor instruments) and [hydra-toaster](https://github.com/echophon/hydra-toaster) (early video editing and effects systems).

## Use

```js
await loadScript('https://cdn.jsdelivr.net/gh/echophon/hydra-euro@v0.5.0/hydra-euro.js')
shape(100, 0, 1.5).fold(8, () => -time * 0.3).out()
```

Always load a **tagged** URL. jsDelivr and the browser cache branch URLs, so a branch URL can serve an older file, which shows up as `TypeError: ….key is not a function`. `loadScript` resolves even when the URL fails, so `hydraEuro.version` tells you what loaded.

Operators whose control matters per pixel come in two forms: `.op(x)` takes one value per frame (a number or `() => …`), and `.opBy(cv, …)` takes a chain whose luma is a per-pixel control voltage, like a patch cable.

The full reference (arguments, maths, ranges) is the comment block at the top of [`hydra-euro.js`](hydra-euro.js). The tables below are the overview.

### Waveshaping

| Function | Type | What it does |
|---|---|---|
| `.fold(freq, phase, spread)` · `.foldBy(cv, depth, freq, fm, spread)` | color · combine | The analog frequency doubler in closed form: n chained doublers = `freq` 2^(n−1), continuous in between. |
| `.foldChain(freq, phase, route, stages)` | color | 1–6 doubler stages with the phase routed (+ / − / off) before each one. |
| `.foldMix(B, stages, mode, centre)` | combine | Fold stages with chain B mixed in between them, so the fold boundaries follow the picture; out-of-range results fold back into range. |
| `.waveshape(mode, gain)` | color | Sine, antisine, exponential, logarithmic, trapezoid, antitrapezoid, asymmetric fold, curve. |
| `.wrapShift(shift, logic)` · `.wrapShiftBy(cv, shift, depth, logic)` | color · combine | The wrap-around value operator and its comparators, with AND / OR / XOR. |

### Oscillators, ramps and motion

| Function | Type | What it does |
|---|---|---|
| `scanOsc(freq, lines, lock, shape, fps)` | src | A beam-time VCO: free running, H-locked or V-locked to the raster, with the crawl exact. |
| `resetOsc(tex, freq, th, taps, shape, gate)` | src | An oscillator hard-synced by a picture: the wave restarts at every rising edge along each line. |
| `ramps(mirror, curve, angle, edge, x, y)` | src | H, V and angled ramps with a scroll generator's wrap, mirror and blank edges. |
| `hydraEuro.scrolls(mode, speed, depth)` | helper | Scroll-generator motion paths as per-frame `{ x, y }` functions. |
| `hydraEuro.accum(rate, wrap)` | helper | A per-frame integrator, so a speed that changes doesn't make the position jump. |

### Keys, logic and compositing

| Function | Type | What it does |
|---|---|---|
| `.key(th, gain, outline)` · `.keyBy(cv, th, gain, depth, outline)` | color · combine | A linear soft key into alpha; fill with `mask` / `layer`. |
| `.hv(mode, curve, pair)` | color | Analog logic on two of the chain's own channels (`pair` 0 r, g · 1 g, b · 2 r, b): `.toYIQ().hv(…, 1)` cuts shapes out of the chroma plane. |
| `.logic(other, mode)` | combine | The same between two chains: avg, AND (min), OR (max), XOR, biased difference, fixed mixes. |
| `.compose(B, mode, key)` | combine | All 12 Porter-Duff modes, keyed by luma or alpha. |
| `.bits(order, op, mask)` · `.alu(B, op)` | color · combine | A 3-bit digitizer with the bits reordered and masked; a 3-bit ALU between chains. |
| `.ribbons(lo, hi, rot, soft)` | color | 3-bit band coding: R / G / B = the band's bits, the window keyed into alpha. |
| `.dither(levels, size, mode)` | color | Ordered Bayer dither in screen pixels: 4×4, 8×8 or 2×2. |

### Coordinates as signals

| Function | Type | What it does |
|---|---|---|
| `.remap(coords, amount)` | combineCoord | Reads the chain at the absolute position given by another chain's (r, g): processed ramps patched into a shape's H/V inputs. |
| `.polar(dir, cx, cy)` | color | A ramp pair converted between cartesian and polar. |

### Colour

| Function | Type | What it does |
|---|---|---|
| `.toYIQ()` · `.fromYIQ()` · `.iq(turn, sat, di, dq)` | color | YIQ in and out; luma-exact hue rotation and saturation. |
| `.lumaHue(hue, spread, sat, colorize)` · `.lumaHueBy(cv, depth, spread, sat)` | color · combine | A luma-to-hue colorizer; the `By` twin sets the hue angle per pixel. |
| `.chromaKey(i0, q0, size, fringe)` · `.chromaKeyBy(cv, depth, size, fringe)` | color · combine | A chroma key in the IQ plane; the `By` twin moves the key colour per pixel. `hydraEuro.iqOf(r, g, b)` gives a colour's `[i, q]`. |
| `.procBy(cv, contrast, bright, hue, sat)` | combine | A proc amp whose controls are per-pixel voltages. |

### Line effects and warps

| Function | Type | What it does |
|---|---|---|
| `scanFilter(tex, width, depth, edge, dry, taps, vertical)` | src | A causal low-pass along the scan line: smear, edges, contour lines. |
| `scanEnhance(tex, enhance, ring, bias, smear, blowout, width, taps)` | src | An overdriven enhancer: peaking, drive, soft clip, streaking highlights. |
| `howlround(tex, zoom, decay, inject, drift, shift, taps, lines)` | src | Line-to-line feedback inside one frame: images fan out down the screen. |
| `phaser(tex, yPhase, iPhase, qPhase, yDisp, iDisp, qDisp, flip)` | src | A per-channel horizontal delay line in YIQ, each channel delayed by its own phase plus its own value; `flip` inverts channels before the delay. |
| `.lineScramble(mode, depth, decode, seed, lines)` · `.lineScrambleColor(…)` | coord · color | Pay-TV line scrambling (cut-and-rotate, shear, line delay) and its matching colour error. |
| `meshWarp(tex, disp, amount, res)` | src | A vertex-mesh warp: piecewise linear, with visible facets. |

The `src` functions that take `tex` read an output (`o0`–`o3`, `s0`–`s3`).

## Examples

[`examples/`](examples) holds 88 sketches. Paste one into the [Hydra editor](https://hydra.ojack.xyz); each loads the tagged library itself. Each uses all four outputs, and its header comment says what each one shows. Most functions have three:

* `name.js` the function at work;
* `name-modes.js` each parameter swept on its own;
* `name-hydra.js` the function chained before, after and inside Hydra's built-ins, including feedback.

Beyond those:

| Example | What it shows |
|---|---|
| `hv-pair` | `.hv` on the chroma plane: shapes cut out of colour |
| `logic-modes` | all six `.logic` modes between the same two chains |

## Develop

```sh
node dev/serve.mjs          # http://localhost:8788/  (←/→ switch examples, c shows the code)
```

The harness loads the local `hydra-euro.js` with no cache.

## Design rules

* Every function is a chain element: `src`, `coord`, `color`, `combine` or `combineCoord`, shown chained in the examples.
* Every argument default is a plain number. A chain passed where a float is expected fails silently (the output just stops updating), for built-ins too: `osc(solid(10))`. Per-pixel control goes through a `…By` combine twin.
* `_st.y` is 0 at the **top** of the screen, so scan lines count down from 0.
* `combine` inputs can't be omitted, and combine functions take a chain, not a number: `.mult(0.5)` throws; use `.color(.5, .5, .5)`.
* `add()` sums alpha too: pass 0 as `color()`'s alpha when adding into a key.
* `scroll*()` and `repeat*()` wrap with `fract()`; `scale()` and `rotate()` don't. A raw `texture2D` read clamps at the edges, so each sampler here chooses: `meshWarp` and `howlround` wrap like `src()`, `scanFilter` / `scanEnhance` treat off-frame as black.
* `kaleid()` folds about the top-left corner without re-centring, so sparse centred sources can come out black.
* `compose` outputs premultiplied colour over black. Hard alpha keys recompose cleanly in feedback; luma keys re-key by brightness each pass. `ribbons` codes every pixel and marks its window only in alpha, so composite it with `layer()`.
* Gain inside a loop compounds: keep `scanEnhance`'s (1 + ring)·(1 − new input) and `howlround`'s total gain below 1, and clip with a max (`.logic(…, 2)`) rather than `.add()`.
* Ordered dither freezes in feedback (a fixed threshold can't fade a pixel): dither after the loop, not inside it.
* `() => time * speed()` jumps whenever `speed` changes; integrate it with `hydraEuro.accum`.

## License

AGPL-3.0; see [LICENSE](LICENSE).
