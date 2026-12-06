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
 * Load in the editor (served by jsDelivr from a tagged GitHub release):
 *   await loadScript('https://cdn.jsdelivr.net/gh/echophon/hydra-lzx@v0.1.0/hydra-lzx.js')
 * loadScript resolves even when the URL fails to load, so check that
 * `hydraLzx.version` exists afterwards.
 */
;(() => {
  const NAME = 'hydra-lzx'
  const VERSION = '0.1.0'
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

  G.hydraLzx = { version: VERSION }
  console.log(`${NAME} ${VERSION} loaded: .fold .foldBy`)
})()
