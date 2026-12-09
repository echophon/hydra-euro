// lumaHueBy modes — one argument at a time on the same colorized radial ramp, with a soft
// rotating square as the CV (the square's inside is luma 1, outside 0, so depth sets the turn between them).
//   o0 depth sweeping −1 → 1 (spread 0): the square's hue turns against the outside
//   o1 spread stepping 0 → 1 → 2 → 4, 3 s each: more spectral rings, the square still offset
//   o2 sat sweeping 0 → 2 (depth ½, spread 1) · o3 depth stepping 0, ¼, ½, ¾ turn, 3 s each
await loadScript(window.HYDRA_EURO_URL || 'https://cdn.jsdelivr.net/gh/echophon/hydra-euro@v0.5.0/hydra-euro.js')

const base = () => shape(100, 0, 1.5).fold(1).lumaHue(0, 1, 1, 1)
const cv = () => shape(4, 0.35, 0.25).rotate(() => time * 0.05)

base().lumaHueBy(cv(), () => Math.sin(time * 0.3), 0).out(o0)

const SPREADS = [0, 1, 2, 4]
base().lumaHueBy(cv(), 0.5, () => SPREADS[Math.floor(time / 3) % 4]).out(o1)

base().lumaHueBy(cv(), 0.5, 1, () => 1 + Math.sin(time * 0.4)).out(o2)

base().lumaHueBy(cv(), () => 0.25 * (Math.floor(time / 3) % 4), 0).out(o3)

render()
