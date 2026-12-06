/*!
 * hydra-lzx.js — LZX Industries–inspired video-synthesis operators for Hydra
 * https://hydra.ojack.xyz  (tested against hydra-synth 1.4.0, WebGL1/regl)
 *
 * Every function is a native Hydra chain element (color / combine / src / coord), so it
 * composes with osc, noise, shape, gradient, modulate*, mult, add, layer and out. LZX's
 * idea is that everything is a voltage, coordinates included (a ramp at 0.5 V is the screen
 * centre); in Hydra, a colour value 0–1 plays the role of 0–1 V.
 *
 * Operators whose control matters per pixel come in two forms:
 *   .op(x)            color: x is one value per frame (a number or () => …)
 *   .opBy(chain, …)   combine: the chain's luma is a per-pixel control voltage (an LZX patch cable)
 *
 * ─── Waveshaping ────────────────────────────────────────────────────────────
 *   <chain>.fold(freq, phase, spread)                            color
 *       The LZX frequency doubler (Staircase, Stairs, DSG3 fold, Navigator mirror), as
 *       T(freq·x + phase) with T(x) = 1 − |1 − 2·fract(x)|: Lars Larsen's doubler extended
 *       periodically. n chained doublers equal freq = 2^(n−1), so freq is a continuous
 *       multiplier: 0.5 = passthrough, 1 = one doubler, 16 = Staircase's five.
 *       Ramps become bars, radial gradients become concentric rings, a camera becomes a
 *       topographic multi-solarize. Increasing phase scrolls every ring seamlessly.
 *       spread 0 folds each channel; spread 1 folds luma into R, G, B at freq, freq/2,
 *       freq/4 (Staircase's /1 /2 /4 outputs). Alpha passes through.
 *   <chain>.foldBy(cv, depth, freq, fm, spread)                  combine
 *       Same, with a per-pixel control voltage from the cv chain's luma (centred on 0.5):
 *       phase += depth·(cv − 0.5); freq ·= 1 + fm·(2cv − 1).
 *       e.g. gradient().foldBy(osc(10, 0.1), 0.5, 6)
 *
 * ─── Oscillators ────────────────────────────────────────────────────────────
 *   scanOsc(freq, lines, lock, shape, fps)                       src
 *       A beam-time VCO (Video Waveform Generator, Prismatic Ray, DWO3). The picture is read
 *       as a raster of `lines` scan lines (0 = one per pixel row); freq is in cycles per
 *       scan line, and the phase runs on through the raster like the beam does.
 *         lock 0 free:     phase freq·(L + x + N·frame). The pattern crawls fract(freq·N)
 *                          cycles per frame (N = lines). The crawl is computed exactly in
 *                          JS, so it doesn't drift however long the patch runs.
 *         lock 1 H-locked: phase freq·x. Resets every line, giving still vertical bars.
 *         lock 2 V-locked: phase freq·(L + x). Resets every frame; bars slope by
 *                          fract(freq) per line, so freq = m/lines gives m near-horizontal bars.
 *       Coarse `lines` (e.g. 24) shows the raster: sloped bars become steps.
 *       shape: 0 sine, 1 triangle, 2 saw, 3 square. Output is grey, alpha 1.
 *       A source like osc: per-pixel FM is .modulateScrollX(chain, amt) (DWO3's linear FM),
 *       and Prismatic Ray's pedestal/multiply/gain is .brightness()/.contrast()/.thresh().
 *
 * ─── Keys and logic ──────────────────────────────────────────────────────────
 *   <chain>.key(th, gain, outline)                               color
 *       The Doorway linear key: k = clamp(½ + gain·(luma − th)). gain 1 is fully soft,
 *       64 nearly hard; a negative gain inverts the key (alpha too). outline 1 rectifies
 *       it into a contour line of width ≈ 2/|gain| around luma = th + ½/gain. Output vec4(k, k, k, k), so it works directly as
 *       a .mask() input (luma) or through .layer() (alpha). The fill is left to Hydra:
 *       fg.mask(<chain>.key(…))  ·  bg.layer(fg.mask(<chain>.key(…))).
 *   <chain>.keyBy(cv, th, gain, depth, outline)                  combine
 *       Same, with the threshold displaced per pixel by the cv chain's luma:
 *       th + depth·(cv − 0.5). This is Doorway's "displacement of the threshold by
 *       another video signal".
 *   <chain>.hv(mode, curve)                                      color
 *       DSG3 analog logic on the chain's own r (H) and g (V) channels, centred and folded
 *       so 0 = centre, 1 = edge: h = |2r−1|^curve, v = |2g−1|^curve.
 *         mode 0 avg (h+v)/2 (diamond; circle with curve 2) · 1 min, AND (cross)
 *              2 max, OR (square) · 3 |h−v|, XOR (X shape)
 *       gradient() carries x in r and y in g, so gradient().hv(…) is a shape signal;
 *       follow it with .key() to cut, or .fold() for concentric copies.
 *   <chain>.logic(other, mode)                                   combine
 *       The same operators between two chains, per channel: 0 avg · 1 min AND ·
 *       2 max OR · 3 |a−b| XOR. Alpha = max.
 *
 * ─── Coordinates as signals ─────────────────────────────────────────────────
 *   <chain>.remap(coords, amount)                                combineCoord
 *       Reads the chain at the *absolute* position given by the coords chain's (r, g):
 *       st' = mix(st, coords.rg, amount). LZX's patch from processed ramps into a shape
 *       generator's H/V inputs. gradient() carries (x, y), so remap(gradient()) is the
 *       identity, and any colour function applied to it becomes a coordinate warp:
 *       src(s0).remap(gradient().fold(1)) mirrors into 2×2 tiles, .remap(gradient().polar())
 *       unwraps into polar coordinates. Built-in modulate() adds an offset instead;
 *       remap equals .modulate(coords.sub(gradient()), amount).
 *   <chain>.polar(dir, cx, cy)                                   color
 *       Converts a ramp pair carried in (r, g) between cartesian and polar (Mapper, Scrolls J):
 *         dir 0: (x, y) → (radius, angle): r = 2·|p − c| (1 at mid-edge), g = angle/2π + ½
 *         dir 1: (radius, angle) → (x, y), the inverse
 *       b and alpha pass through. As on LZX hardware, a non-square frame makes circles
 *       ellipses; for true circles, scale x first: gradient().scale(1, () => height / width, 1).
 *       Angle runs clockwise on screen (Hydra's y points down) and wraps at 9 o'clock.
 *
 * Load in the editor (served by jsDelivr from a tagged GitHub release):
 *   await loadScript('https://cdn.jsdelivr.net/gh/echophon/hydra-lzx@v0.2.0/hydra-lzx.js')
 * loadScript resolves even when the URL fails to load, so check that
 * `hydraLzx.version` exists afterwards.
 */
;(() => {
  const NAME = 'hydra-lzx'
  const VERSION = '0.2.0'
  const fail = (msg) => { throw new Error(`${NAME}: ${msg}`) }

  const G = window
  if (typeof G.setFunction !== 'function' || typeof G.osc !== 'function') {
    fail('Hydra globals not found (setFunction/osc). Load this inside the Hydra editor or a makeGlobal embed.')
  }
  // NB (hydra-synth 1.4): function-valued *defaults* in setFunction are pasted into the GLSL as
  // text and break compilation, so every default here is a plain number.

  // T(x) = 1 − |1 − 2·fract(x)| applied to vec3 x (shared by fold and foldBy)
  const FOLD_BODY = `
      vec3 x;
      if (spread > 0.5) {
        float l = dot(_c0.rgb, vec3(0.299, 0.587, 0.114));
        x = l * f * vec3(1.0, 0.5, 0.25) + ph;
      } else {
        x = _c0.rgb * f + ph;
      }
      return vec4(1.0 - abs(1.0 - 2.0 * fract(x)), _c0.a);`

  setFunction({
    name: 'fold',
    type: 'color',
    inputs: [
      { type: 'float', name: 'freq', default: 4 },
      { type: 'float', name: 'phase', default: 0 },
      { type: 'float', name: 'spread', default: 0 },
    ],
    glsl: `
      float f = freq, ph = phase;` + FOLD_BODY,
  })

  setFunction({
    name: 'foldBy',
    type: 'combine',
    inputs: [
      { type: 'float', name: 'depth', default: 0.5 },
      { type: 'float', name: 'freq', default: 4 },
      { type: 'float', name: 'fm', default: 0 },
      { type: 'float', name: 'spread', default: 0 },
    ],
    glsl: `
      float cv = dot(_c1.rgb, vec3(0.299, 0.587, 0.114));
      float ph = depth * (cv - 0.5);
      float f = freq * (1.0 + fm * (2.0 * cv - 1.0));` + FOLD_BODY,
  })

  // ─── scanOsc ──────────────────────────────────────────────────────────────
  // The src shader takes the free-running crawl as a uniform (crawl, in cycles, already
  // wrapped to [0,1)), so GLSL never multiplies by a growing frame count.
  setFunction({
    name: '_lzxScanOsc',
    type: 'src',
    inputs: [
      { type: 'float', name: 'freq', default: 8 },
      { type: 'float', name: 'lines', default: 0 },
      { type: 'float', name: 'lock', default: 0 },
      { type: 'float', name: 'shape', default: 0 },
      { type: 'float', name: 'crawl', default: 0 },
    ],
    glsl: `
      float N = lines > 0.5 ? floor(lines) : resolution.y;
      float L = floor(_st.y * N);                  // scan line index from the top (Hydra's _st.y is 0 at the top)
      float ph;
      if (lock > 0.5 && lock < 1.5) ph = freq * _st.x;
      else {
        // fract(freq·L) first: keeps the integer part out of fp32
        ph = fract(fract(freq) * L) + freq * _st.x;
        if (lock < 0.5) ph += crawl;
      }
      ph = fract(ph);
      float w = shape < 0.5 ? 0.5 - 0.5 * cos(6.2831853 * ph)
              : shape < 1.5 ? 1.0 - abs(1.0 - 2.0 * ph)
              : shape < 2.5 ? ph
              : step(0.5, ph);
      return vec4(vec3(w), 1.0);`,
  })

  // Hydra calls function arguments once per frame; resolve one to a number.
  const val = (v) => (typeof v === 'function' ? v({ time: G.time, bpm: G.bpm }) : v)
  const fract = (x) => x - Math.floor(x)

  G.scanOsc = (freq = 8, lines = 0, lock = 0, shape = 0, fps = 60) => {
    // fract(freq·N) is the drift per frame; fract(drift·frame) in float64 stays exact.
    const crawl = () => {
      const f = val(freq), n = val(lines), N = n > 0.5 ? Math.floor(n) : G.height
      return fract(fract(f * N) * Math.floor(val(fps) * G.time))
    }
    return G._lzxScanOsc(freq, lines, lock, shape, crawl)
  }

  // ─── key / keyBy ──────────────────────────────────────────────────────────
  const KEY_BODY = `
      float x = dot(_c0.rgb, vec3(0.299, 0.587, 0.114));
      float kr = 0.5 + gain * (x - t);
      float k = outline > 0.5 ? clamp(1.0 - abs(kr - 1.0), 0.0, 1.0) : clamp(kr, 0.0, 1.0);
      return vec4(k);`

  setFunction({
    name: 'key',
    type: 'color',
    inputs: [
      { type: 'float', name: 'th', default: 0.5 },
      { type: 'float', name: 'gain', default: 8 },
      { type: 'float', name: 'outline', default: 0 },
    ],
    glsl: `
      float t = th;` + KEY_BODY,
  })

  setFunction({
    name: 'keyBy',
    type: 'combine',
    inputs: [
      { type: 'float', name: 'th', default: 0.5 },
      { type: 'float', name: 'gain', default: 8 },
      { type: 'float', name: 'depth', default: 0.5 },
      { type: 'float', name: 'outline', default: 0 },
    ],
    glsl: `
      float t = th + depth * (dot(_c1.rgb, vec3(0.299, 0.587, 0.114)) - 0.5);` + KEY_BODY,
  })

  // ─── hv / logic (DSG3) ────────────────────────────────────────────────────
  setFunction({
    name: 'hv',
    type: 'color',
    inputs: [
      { type: 'float', name: 'mode', default: 0 },
      { type: 'float', name: 'curve', default: 1 },
    ],
    glsl: `
      vec2 p = pow(abs(2.0 * _c0.rg - 1.0), vec2(max(curve, 0.01)));
      float o = mode < 0.5 ? 0.5 * (p.x + p.y)
              : mode < 1.5 ? min(p.x, p.y)
              : mode < 2.5 ? max(p.x, p.y)
              : abs(p.x - p.y);
      return vec4(vec3(o), 1.0);`,
  })

  setFunction({
    name: 'logic',
    type: 'combine',
    inputs: [{ type: 'float', name: 'mode', default: 1 }],
    glsl: `
      vec3 a = _c0.rgb, b = _c1.rgb;
      vec3 o = mode < 0.5 ? 0.5 * (a + b)
             : mode < 1.5 ? min(a, b)
             : mode < 2.5 ? max(a, b)
             : abs(a - b);
      return vec4(o, max(_c0.a, _c1.a));`,
  })

  // ─── remap / polar ────────────────────────────────────────────────────────
  setFunction({
    name: 'remap',
    type: 'combineCoord',
    inputs: [{ type: 'float', name: 'amount', default: 1 }],
    glsl: `
      return mix(_st, _c0.rg, amount);`,
  })

  setFunction({
    name: 'polar',
    type: 'color',
    inputs: [
      { type: 'float', name: 'dir', default: 0 },
      { type: 'float', name: 'cx', default: 0.5 },
      { type: 'float', name: 'cy', default: 0.5 },
    ],
    glsl: `
      if (dir < 0.5) {
        vec2 p = _c0.rg - vec2(cx, cy);
        return vec4(2.0 * length(p), atan(p.y, p.x) / 6.2831853 + 0.5, _c0.b, _c0.a);
      }
      float a = (_c0.g - 0.5) * 6.2831853;
      return vec4(vec2(cx, cy) + 0.5 * _c0.r * vec2(cos(a), sin(a)), _c0.b, _c0.a);`,
  })

  G.hydraLzx = { version: VERSION }
  console.log(`${NAME} ${VERSION} loaded: .fold .foldBy scanOsc .key .keyBy .hv .logic .remap .polar`)
})()
