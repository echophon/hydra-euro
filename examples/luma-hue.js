// lumaHue — the luma-to-hue colorizer: chroma is rotated by hue + spread·(luma − ½) turns, so
// every brightness level gets its own hue. Luma (YIQ) is left exactly as it was.
//   <chain>.lumaHue(hue, spread, sat, colorize)   colorize 1 starts from a fixed chroma, so grey turns into rainbow
//   o0 a radial ramp colorized into spectral rings · o1 after .fold(): each fold repeats the spectrum
//   o2 a coloured noise field rotated by its own luma, hue cycling with hydraEuro.accum
//   o3 a colour osc with spread swinging through 0 (spread 0 = a plain uniform hue turn)
await loadScript(window.HYDRA_EURO_URL || 'https://cdn.jsdelivr.net/gh/echophon/hydra-euro@v0.4.0/hydra-euro.js')

shape(100, 0, 1.5).lumaHue(() => time * 0.05, 3, 1, 1).out(o0)

ramps().r().fold(3, () => time * 0.1).lumaHue(0, 1, 1, 1).out(o1)

noise(3, 0.1).color(1, 0.6, 0.3).lumaHue(hydraEuro.accum(0.1, 1), 2).out(o2)

osc(20, 0.05, 1.5).lumaHue(() => 0.2 * Math.sin(time * 0.3), () => 2 * Math.sin(time * 0.2), 1.2).out(o3)

render()
