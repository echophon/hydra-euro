/*!
 * hydra-euro.js — modular (Eurorack-style) video-synthesis operators for Hydra
 * https://hydra.ojack.xyz  (tested against hydra-synth 1.4.0, WebGL1/regl)
 *
 * Every function is a native Hydra chain element (color / combine / src / coord), so it
 * composes with osc, noise, shape, gradient, modulate*, mult, add, layer and out. The modular
 * idea is that everything is a voltage, coordinates included (a ramp at 0.5 V is the screen
 * centre); in Hydra, a colour value 0–1 plays the role of 0–1 V.
 *
 * Operators whose control matters per pixel come in two forms:
 *   .op(x)            color: x is one value per frame (a number or () => …)
 *   .opBy(chain, …)   combine: the chain's luma is a per-pixel control voltage (a patch cable)
 *
 * ─── Waveshaping ────────────────────────────────────────────────────────────
 *   <chain>.fold(freq, phase, spread)                            color
 *       The analog frequency doubler (wavefolder / mirror stages of video-synth modules), as
 *       T(freq·x + phase) with T(x) = 1 − |1 − 2·fract(x)|: the classic doubler extended
 *       periodically. n chained doublers equal freq = 2^(n−1), so freq is a continuous
 *       multiplier: 0.5 = passthrough, 1 = one doubler, 16 = five cascaded doublers.
 *       Ramps become bars, radial gradients become concentric rings, a camera becomes a
 *       topographic multi-solarize. Increasing phase scrolls every ring seamlessly.
 *       spread 0 folds each channel; spread 1 folds luma into R, G, B at freq, freq/2,
 *       freq/4 (/1 /2 /4 outputs). Alpha passes through.
 *   <chain>.foldBy(cv, depth, freq, fm, spread)                  combine
 *       Same, with a per-pixel control voltage from the cv chain's luma (centred on 0.5):
 *       phase += depth·(cv − 0.5); freq ·= 1 + fm·(2cv − 1).
 *       e.g. gradient().foldBy(osc(10, 0.1), 0.5, 6)
 *
 * ─── Oscillators ────────────────────────────────────────────────────────────
 *   scanOsc(freq, lines, lock, shape, fps)                       src
 *       A beam-time VCO (as on video-synth oscillator modules). The picture is read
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
 *       A source like osc: per-pixel FM is .modulateScrollX(chain, amt) (linear FM, as on an analog video oscillator),
 *       and an oscillator module's pedestal/multiply/gain is .brightness()/.contrast()/.thresh().
 *
 *   resetOsc(tex, freq, th, taps, shape, gate)                   src (reads an output)
 *       An oscillator hard-synced by a picture (an oscillator's reset input). Along
 *       each scan line, every rising crossing of tex's luma through th restarts the wave,
 *       so the waveform starts fresh at every left edge of every shape. freq is in cycles
 *       per frame width. With no edge to the left, the line start is the reset (H-locked).
 *       gate 1 holds the output at 0 while the sync image is above th (an oscillator's gate mode).
 *       The search looks up to `taps` steps left (≤ 64, spanning the line so far), then
 *       bisects the bracketing step 6 times, so a hard edge is found to 1/64 of a step:
 *       ≤ taps + 6 reads. shape: 0 sine · 1 triangle · 2 saw · 3 square, all 0 at reset.
 *       tex is a rendered output or source: shape(4).out(o1); resetOsc(o1, 30).out(o0).
 *       The result chains like osc: .fold(), .key(), .modulateScrollX(), .color().
 *       Along a nearly horizontal anti-aliased edge the sync luma hovers at th, so resets
 *       can flicker into a dotted line on that row, as with an analog comparator. A harder
 *       sync image (shape smoothing ≈ 0, or .thresh()) reduces it.
 *
 * ─── Filters ─────────────────────────────────────────────────────────────────
 *   scanFilter(tex, width, depth, edge, dry, taps, vertical)     src (reads an output)
 *       The Contour / Curtain filter: a causal low-pass along the scan line. Each pixel
 *       sees an exponentially weighted past of its own line (time constant `width`, as
 *       a fraction of the frame width), sampled with `taps` taps (≤ 32) over 3·width.
 *       Off the left edge is blanking (black). HP = x − LP, and edge picks what is added:
 *         0 HP, raw and bipolar · 1 |HP| (both edges) · 2 rising only · 3 falling only
 *       out = dry·x + depth·edge-signal. dry 1 + depth > 0 sharpens / adds edge glow;
 *       edge 0 + depth −1 is the low-pass itself: the analog "smear to the right";
 *       dry 0 gives the edge signal alone (edge 0 is bipolar inside a chain: add
 *       .brightness(0.5) to see it). vertical 1 filters downward instead, which analog
 *       hardware couldn't do without a frame buffer.
 *       tex is a rendered output or source; follow with .fold(), .key(), .colorize().
 *       Sabattier + Mackie lines: src(s0).fold(1.5).out(o1); scanFilter(o1, .005, 2, 1, 1).out()
 *
 * ─── Keys and logic ──────────────────────────────────────────────────────────
 *   <chain>.key(th, gain, outline)                               color
 *       The linear key: k = clamp(½ + gain·(luma − th)). gain 1 is fully soft,
 *       64 nearly hard; a negative gain inverts the key (alpha too). outline 1 rectifies
 *       it into a contour line of width ≈ 2/|gain| around luma = th + ½/gain. Output vec4(k, k, k, k), so it works directly as
 *       a .mask() input (luma) or through .layer() (alpha). The fill is left to Hydra:
 *       fg.mask(<chain>.key(…))  ·  bg.layer(fg.mask(<chain>.key(…))).
 *   <chain>.keyBy(cv, th, gain, depth, outline)                  combine
 *       Same, with the threshold displaced per pixel by the cv chain's luma:
 *       th + depth·(cv − 0.5). The threshold is displaced by another video
 *       signal.
 *   <chain>.hv(mode, curve)                                      color
 *       Analog logic on the chain's own r (H) and g (V) channels, centred and folded
 *       so 0 = centre, 1 = edge: h = |2r−1|^curve, v = |2g−1|^curve.
 *         mode 0 avg (h+v)/2 (diamond; circle with curve 2) · 1 min, AND (cross)
 *              2 max, OR (square) · 3 |h−v|, XOR (X shape)
 *       gradient() carries x in r and y in g, so gradient().hv(…) is a shape signal;
 *       follow it with .key() to cut, or .fold() for concentric copies.
 *   <chain>.logic(other, mode)                                   combine
 *       The same operators between two chains, per channel: 0 avg · 1 min AND ·
 *       2 max OR · 3 |a−b| XOR. Alpha = max.
 *
 * ─── Ramps and motion ───────────────────────────────────────────────────────
 *   ramps(mirror, curve, angle, edge, x, y)                      src
 *       A video synth's ramp generator + angle rotation: r = H, g = V (0 at the left / top),
 *       b = H and V blended at a nominal angle in degrees (0 = H, 90 = V, 180 = 1 − H,
 *       270 = 1 − V, continuous in between: Angles' fixed ratios, filled in).
 *         mirror 1 folds H into a triangle (peak 1 at the centre), mirror 2 folds both
 *         curve   exponent on both ramps (<1 log-like, brightens; >1 exp-like, darkens)
 *         edge    what a ramp does past the frame, as a scroll generator: 0 wrap (sawtooth) ·
 *                 1 mirror (a canvas twice the size) · 2 blank (black)
 *         x, y    phase offsets of the H and V ramps (the scroll position): patch
 *                 hydraEuro.scrolls(…).x / .y here. Use these rather than .scroll(): Hydra's
 *                 scroll*() and repeat*() wrap coordinates with fract() themselves, so the
 *                 mirror and blank edges would never be reached. .scale() and .rotate()
 *                 don't wrap, so the edge modes apply after them.
 *       A drop-in for gradient() in front of .hv(), .polar(), .remap(), .fold(); .b() takes the
 *       angled ramp alone. One difference: the edge mode applies to any coordinate past 0…1,
 *       so for the aspect stretch .scale(1, () => height / width, 1) use gradient(), which
 *       passes it through, or ramps' edge wraps it into blocks.
 *   hydraEuro.scrolls(mode, speed, depth) → { x, y }               JS helper
 *       A scroll generator's motion paths as per-frame functions, for any float argument:
 *       ramps(0, 1, 45, 1, m.x, m.y), .fold(8, m.x), .rotate(m.x). speed in cycles per second
 *       (a number or () => …), depth = amplitude (default 0.5). x and y are centred on 0.
 *         'H' 'V' 'HV'  linear drift (sawtooth from −depth to +depth)
 *         'O'   orbit: cosine / sine, x scaled by height/width so it's round on screen
 *         'PP'  bounce: triangle in x, sine in y (the "DVD logo")
 *         'C'   a square path with slow-out / slow-in at each corner (slewed trapezoid)
 *         'J'   polar: an orbit whose radius breathes (a rosette)
 *         'R'   random, smoothly interpolated · 'RH' random, held (sample and hold)
 *
 * ─── Coordinates as signals ─────────────────────────────────────────────────
 *   <chain>.remap(coords, amount)                                combineCoord
 *       Reads the chain at the *absolute* position given by the coords chain's (r, g):
 *       st' = mix(st, coords.rg, amount). The modular patch from processed ramps into a shape
 *       generator's H/V inputs. gradient() carries (x, y), so remap(gradient()) is the
 *       identity, and any colour function applied to it becomes a coordinate warp:
 *       src(s0).remap(gradient().fold(1)) mirrors into 2×2 tiles, .remap(gradient().polar())
 *       unwraps into polar coordinates. Built-in modulate() adds an offset instead;
 *       remap equals .modulate(coords.sub(gradient()), amount).
 *   <chain>.polar(dir, cx, cy)                                   color
 *       Converts a ramp pair carried in (r, g) between cartesian and polar (a coordinate mapper; scrolls mode J):
 *         dir 0: (x, y) → (radius, angle): r = 2·|p − c| (1 at mid-edge), g = angle/2π + ½
 *         dir 1: (radius, angle) → (x, y), the inverse
 *       b and alpha pass through. As on analog video hardware, a non-square frame makes circles
 *       ellipses; for true circles, scale x first: gradient().scale(1, () => height / width, 1).
 *       Angle runs clockwise on screen (Hydra's y points down) and wraps at 9 o'clock.
 *
 * ─── Colour ──────────────────────────────────────────────────────────────────
 *   <chain>.ribbons(lo, hi, rot, soft)                           color
 *       The Ribbons 3-bit digitizer with the Octal sequencer's rotation. Luma between lo and
 *       hi is cut into 8 bands; the band index, rotated by rot (mod 8), is written out as
 *       bits: R = fours, G = twos, B = ones, the "instant colour bar effect". Alpha is the
 *       window key (1 inside lo…hi). soft 0 gives hard bands; up to 1 blends each band
 *       into the next. A .fold() before it multiplies the bands.
 *   <chain>.toYIQ()  /  <chain>.fromYIQ()                        color
 *       NTSC YIQ, as in a video colour processor: (Y, I + ½, Q + ½) in r, g, b, unipolar so it survives an
 *       8-bit buffer. Process luma and chroma separately in between: .r() is luma alone;
 *       .toYIQ().fold(3).fromYIQ() folds all three. fromYIQ is the exact inverse.
 *   <chain>.iq(turn, sat, di, dq)                                color
 *       Rotates chroma by `turn` (in turns), scales it by sat, and offsets it by (di, dq),
 *       keeping luma Y exact. Unlike hue() (HSV), a hue cycle doesn't change brightness.
 *   <chain>.chromaKey(i0, q0, size, fringe)                      color
 *       A polar chroma keyer: a soft square window around (i0, q0) in the IQ plane; selected colours
 *       get alpha 0, so bg.layer(fg.chromaKey()) is a green screen. Defaults target pure
 *       green (−0.274, −0.523); size is the window's half-width and fringe its soft edge.
 *       rgb passes through, and alpha is multiplied. I and Q scale with brightness, so aim the
 *       key at the real screen colour: .chromaKey(...hydraEuro.iqOf(0.1, 0.75, 0.15), 0.1, 0.05).
 *   hydraEuro.iqOf(r, g, b) → [i, q]                              JS helper
 *       The chroma of an RGB colour (0–1), for chromaKey's (i0, q0) or iq's (di, dq).
 *
 * Load in the editor (served by jsDelivr from a tagged GitHub release):
 *   await loadScript('https://cdn.jsdelivr.net/gh/echophon/hydra-euro@v0.3.0/hydra-euro.js')
 * loadScript resolves even when the URL fails to load, so check that
 * `hydraEuro.version` exists afterwards.
 */
;(() => {
  const NAME = 'hydra-euro'
  const VERSION = '0.3.0'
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
    name: '_euroScanOsc',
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
    return G._euroScanOsc(freq, lines, lock, shape, crawl)
  }

  // Default texture for sampler inputs: Hydra's first output
  const H = G.hydraSynth || G._hydra
  const out0 = (H && H.o && H.o[0]) || G.o0

  // ─── resetOsc (oscillator reset by an image) ────────────────────
  setFunction({
    name: 'resetOsc',
    type: 'src',
    inputs: [
      { type: 'sampler2D', name: 'tex', default: out0 },
      { type: 'float', name: 'freq', default: 20 },
      { type: 'float', name: 'th', default: 0.5 },
      { type: 'float', name: 'taps', default: 32 },
      { type: 'float', name: 'shape', default: 0 },
      { type: 'float', name: 'gate', default: 0 },
    ],
    glsl: `
      const vec3 LW = vec3(0.299, 0.587, 0.114);
      float K = clamp(floor(taps), 1.0, 64.0);
      float dx = max(_st.x / K, 1.0 / resolution.x);
      float here = dot(texture2D(tex, _st).rgb, LW);
      float prev = here, dist = _st.x;       // no edge: reset at the line start (H-locked)
      for (int k = 1; k <= 64; k++) {
        if (float(k) > K || float(k) * dx > _st.x + 1e-6) break;
        float x1 = _st.x - float(k) * dx;
        float l = dot(texture2D(tex, vec2(x1, _st.y)).rgb, LW);
        if (l < th && prev >= th) {
          // the crossing is in [x1, x1 + dx]: below th at a, at/above th at b. Bisect.
          float a = x1, b = x1 + dx;
          for (int j = 0; j < 6; j++) {
            float m = 0.5 * (a + b);
            if (dot(texture2D(tex, vec2(m, _st.y)).rgb, LW) < th) a = m; else b = m;
          }
          dist = _st.x - 0.5 * (a + b);
          break;
        }
        prev = l;
      }
      float ph = fract(freq * dist);
      float w = shape < 0.5 ? 0.5 - 0.5 * cos(6.2831853 * ph)
              : shape < 1.5 ? 1.0 - abs(1.0 - 2.0 * ph)
              : shape < 2.5 ? ph
              : step(0.5, ph);
      if (gate > 0.5 && here >= th) w = 0.0;
      return vec4(vec3(w), 1.0);`,
  })

  // ─── scanFilter (Contour / Curtain) ───────────────────────────────────────
  setFunction({
    name: 'scanFilter',
    type: 'src',
    inputs: [
      { type: 'sampler2D', name: 'tex', default: out0 },
      { type: 'float', name: 'width', default: 0.02 },
      { type: 'float', name: 'depth', default: 1 },
      { type: 'float', name: 'edge', default: 1 },
      { type: 'float', name: 'dry', default: 1 },
      { type: 'float', name: 'taps', default: 12 },
      { type: 'float', name: 'vertical', default: 0 },
    ],
    glsl: `
      // "earlier on the beam": left along the line, or up (Hydra's _st.y is 0 at the top)
      vec2 dir = vertical > 0.5 ? vec2(0.0, -1.0) : vec2(-1.0, 0.0);
      float K = clamp(floor(taps), 1.0, 32.0);
      float wd = max(width, 1e-4);
      float d = max(3.0 * wd / K, 1.0 / resolution.x);
      vec4 x0 = texture2D(tex, _st);
      vec3 acc = x0.rgb;
      float ws = 1.0;
      for (int k = 1; k <= 32; k++) {
        if (float(k) > K) break;
        vec2 p = _st + dir * d * float(k);
        float w = exp(-float(k) * d / wd);
        vec3 sm = (p.x < 0.0 || p.y < 0.0) ? vec3(0.0) : texture2D(tex, p).rgb; // blanking is black
        acc += w * sm;
        ws += w;
      }
      vec3 hp = x0.rgb - acc / ws;
      vec3 e = edge < 0.5 ? hp : edge < 1.5 ? abs(hp) : edge < 2.5 ? max(hp, 0.0) : max(-hp, 0.0);
      return vec4(dry * x0.rgb + depth * e, x0.a);`,
  })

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

  // ─── hv / logic (analog logic) ────────────────────────────────────────────────────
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

  // ─── ramps (ramp generator + angle) ───────────────────────────────────────
  setFunction({
    name: 'ramps',
    type: 'src',
    inputs: [
      { type: 'float', name: 'mirror', default: 0 },
      { type: 'float', name: 'curve', default: 1 },
      { type: 'float', name: 'angle', default: 45 },
      { type: 'float', name: 'edge', default: 0 },
      { type: 'float', name: 'x', default: 0 },
      { type: 'float', name: 'y', default: 0 },
    ],
    glsl: `
      vec2 p = _st + vec2(x, y);
      vec2 w = edge < 0.5 ? fract(p) : edge < 1.5 ? 1.0 - abs(1.0 - mod(p, 2.0)) : clamp(p, 0.0, 1.0);
      float inside = edge > 1.5 ? step(0.0, p.x) * step(p.x, 1.0) * step(0.0, p.y) * step(p.y, 1.0) : 1.0;
      if (mirror > 0.5) w.x = 1.0 - abs(1.0 - 2.0 * w.x);
      if (mirror > 1.5) w.y = 1.0 - abs(1.0 - 2.0 * w.y);
      w = pow(w, vec2(max(curve, 0.01)));
      float a = mod(angle, 360.0) / 90.0, q = floor(a), t = a - q;
      vec4 P = vec4(w.x, w.y, 1.0 - w.x, 1.0 - w.y);   // H, V, ~H, ~V (Angles' A B C D)
      float m0 = q < 0.5 ? P.x : q < 1.5 ? P.y : q < 2.5 ? P.z : P.w;
      float m1 = q < 0.5 ? P.y : q < 1.5 ? P.z : q < 2.5 ? P.w : P.x;
      return vec4(vec3(w, mix(m0, m1, t)) * inside, 1.0);`,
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

  // ─── ribbons (Ribbons + Octal sequencer) ──────────────────────────────────
  setFunction({
    name: 'ribbons',
    type: 'color',
    inputs: [
      { type: 'float', name: 'lo', default: 0 },
      { type: 'float', name: 'hi', default: 1 },
      { type: 'float', name: 'rot', default: 0 },
      { type: 'float', name: 'soft', default: 0 },
    ],
    glsl: `
      float l = dot(_c0.rgb, vec3(0.299, 0.587, 0.114));
      float u = clamp((l - lo) / max(hi - lo, 1e-4), 0.0, 0.99999) * 8.0;
      float q = floor(u), f = u - q;
      float a = mod(q + floor(rot), 8.0), b = mod(a + 1.0, 8.0);
      vec3 b0 = vec3(floor(a / 4.0), mod(floor(a / 2.0), 2.0), mod(a, 2.0));
      vec3 b1 = vec3(floor(b / 4.0), mod(floor(b / 2.0), 2.0), mod(b, 2.0));
      vec3 c = soft > 0.0 ? mix(b0, b1, smoothstep(1.0 - soft, 1.0, f)) : b0;
      return vec4(c, step(lo, l) * step(l, hi));`,
  })

  // ─── YIQ (colour processor) ─────────────────────────────────────────────────────────
  // NTSC forward matrix; the inverse is computed exactly (not the rounded textbook one)
  const TO_IQ = `
      vec3 c = _c0.rgb;
      float Y = dot(c, vec3(0.299, 0.587, 0.114));
      vec2 iq = vec2(dot(c, vec3(0.596, -0.274, -0.322)), dot(c, vec3(0.211, -0.523, 0.312)));`
  const FROM_IQ = (Y, I, Q) =>
    `vec3(${Y} + 0.956171 * ${I} + 0.621433 * ${Q}, ${Y} - 0.272689 * ${I} - 0.646813 * ${Q}, ${Y} - 1.103744 * ${I} + 1.700623 * ${Q})`

  setFunction({
    name: 'toYIQ',
    type: 'color',
    inputs: [],
    glsl: TO_IQ + `
      return vec4(Y, iq + 0.5, _c0.a);`,
  })

  setFunction({
    name: 'fromYIQ',
    type: 'color',
    inputs: [],
    glsl: `
      float Y = _c0.r, I = _c0.g - 0.5, Q = _c0.b - 0.5;
      return vec4(${FROM_IQ('Y', 'I', 'Q')}, _c0.a);`,
  })

  setFunction({
    name: 'iq',
    type: 'color',
    inputs: [
      { type: 'float', name: 'turn', default: 0 },
      { type: 'float', name: 'sat', default: 1 },
      { type: 'float', name: 'di', default: 0 },
      { type: 'float', name: 'dq', default: 0 },
    ],
    glsl: TO_IQ + `
      float a = 6.2831853 * turn, ca = cos(a), sa = sin(a);
      iq = sat * vec2(ca * iq.x - sa * iq.y, sa * iq.x + ca * iq.y) + vec2(di, dq);
      return vec4(${FROM_IQ('Y', 'iq.x', 'iq.y')}, _c0.a);`,
  })

  // ─── chromaKey (polar chroma key) ─────────────────────────────────────────────
  setFunction({
    name: 'chromaKey',
    type: 'color',
    inputs: [
      { type: 'float', name: 'i0', default: -0.274 },
      { type: 'float', name: 'q0', default: -0.523 },
      { type: 'float', name: 'size', default: 0.2 },
      { type: 'float', name: 'fringe', default: 0.1 },
    ],
    glsl: TO_IQ + `
      vec2 d = abs(iq - vec2(i0, q0));
      float k = clamp((size - max(d.x, d.y)) / max(fringe, 1e-3) + 0.5, 0.0, 1.0);
      return vec4(c, _c0.a * (1.0 - k));`,
  })

  const iqOf = (r, g, b) => [0.596 * r - 0.274 * g - 0.322 * b, 0.211 * r - 0.523 * g + 0.312 * b]

  // ─── scrolls (scroll-generator motion paths) ─────────────────────────────
  const tri = (u) => 1 - Math.abs(1 - 2 * fract(u)) // 0 → 1 → 0, period 1
  const ease = (u) => u * u * (3 - 2 * u)
  // Smooth-cornered square loop, phase u in [0,1): each quarter eases one coordinate across
  const squarePath = (u) => {
    const k = Math.floor(fract(u) * 4), e = ease(fract(u) * 4 - k)
    return [[e, 0], [1, e], [1 - e, 1], [0, 1 - e]][k]
  }
  // Seeded value noise (one random value per integer, per channel)
  const hash = (n, seed) => fract(Math.sin(n * 127.1 + seed * 311.7) * 43758.5453)
  const vnoise = (u, seed, held) => {
    const i = Math.floor(u), f = u - i
    return held ? hash(i, seed) : hash(i, seed) + (hash(i + 1, seed) - hash(i, seed)) * ease(f)
  }

  const PATHS = {
    H: (u) => [2 * fract(u) - 1, 0],
    V: (u) => [0, 2 * fract(u) - 1],
    HV: (u) => [2 * fract(u) - 1, 2 * fract(u) - 1],
    O: (u) => [Math.cos(2 * Math.PI * u) * (G.height / G.width), Math.sin(2 * Math.PI * u)],
    PP: (u) => [2 * tri(u) - 1, Math.sin(2 * Math.PI * u * 0.618)],
    C: (u) => squarePath(u).map((v) => 2 * v - 1),
    J: (u) => {
      const r = 0.6 + 0.4 * Math.cos(2 * Math.PI * u * 5)
      return [r * Math.cos(2 * Math.PI * u) * (G.height / G.width), r * Math.sin(2 * Math.PI * u)]
    },
    R: (u) => [2 * vnoise(u, 1, false) - 1, 2 * vnoise(u, 2, false) - 1],
    RH: (u) => [2 * vnoise(u, 1, true) - 1, 2 * vnoise(u, 2, true) - 1],
  }

  const scrolls = (mode = 'O', speed = 0.1, depth = 0.5) => {
    const path = PATHS[String(mode).toUpperCase()]
    if (!path) fail(`scrolls: unknown mode '${mode}' (one of ${Object.keys(PATHS).join(' ')})`)
    // Hydra may pass ({ time }) to argument functions; fall back to the global clock.
    const at = (props, k) => {
      const t = props && typeof props.time === 'number' ? props.time : G.time
      return val(depth) * path(val(speed) * t)[k]
    }
    return { x: (props) => at(props, 0), y: (props) => at(props, 1) }
  }

  G.hydraEuro = { version: VERSION, iqOf, scrolls }
  console.log(`${NAME} ${VERSION} loaded: .fold .foldBy scanOsc resetOsc scanFilter .key .keyBy .hv .logic .remap .polar .ribbons .toYIQ .fromYIQ .iq .chromaKey ramps · hydraEuro.scrolls`)
})()
