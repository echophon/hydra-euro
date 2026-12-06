// ramps × Hydra — ramps as a signal source for built-ins (and the other way round).
//   o0 ramps as a modulate() source: mirrored, curved ramps bend an osc symmetrically about the centre
//   o1 coordinate functions before ramps: kaleid() + rotate() turn the angled ramp into a star,
//      posterize() steps it, colorama() colours it
//   o2 two ramps through diff() (analog XOR) and mult(osc): a woven pattern
//   o3 ramps(…, edge 1) under modulateScale(osc) and pixelate(): mirror edges keep it seamless
await loadScript(window.HYDRA_LZX_URL || 'https://cdn.jsdelivr.net/gh/echophon/hydra-lzx@v0.2.0/hydra-lzx.js')

osc(20, 0.05, 1.2).modulate(ramps(2, 2), () => 0.3 * Math.sin(time * 0.4)).out(o0)

ramps(1, 1, 45).kaleid(6).rotate(() => time * 0.1).b().posterize(6, 1).colorama(() => time * 0.02).out(o1)

ramps(1, 1, 0).diff(ramps(0, 1, 90).rotate(() => 0.3 * Math.sin(time * 0.2)))
  .mult(osc(40, 0.05, 1)).out(o2)

ramps(0, 1, 30, 1).modulateScale(osc(4, 0.05), 0.6).pixelate(48, 27).fold(2, () => time * 0.1)
  .color(1, 0.6, 0.9).out(o3)

render()
