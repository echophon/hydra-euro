// scanOsc modes — lock, shape and lines.
//   o0 H-locked (lock 1), shape cycling every 2 s: sine → triangle → saw → square
//   o1 V-locked (lock 2) on 32 lines: freq = m/32 gives m near-horizontal bars, m stepping 3…7
//   o2 free-running (lock 0): freq·lines just off a whole number, so the bars crawl; the
//      fractional part swings ±0.01 cycles per frame, so the crawl slows, stops and reverses
//   o3 lines stepping 8 → 16 → 32 → 64: the same sloped saw, its raster getting finer
await loadScript(window.HYDRA_EURO_URL || 'https://cdn.jsdelivr.net/gh/echophon/hydra-euro@v0.5.0/hydra-euro.js')

scanOsc(6, 0, 1, () => Math.floor(time / 2) % 4).color(1, 0.6, 0.2).out(o0)

scanOsc(() => (3 + (Math.floor(time) % 5)) / 32, 32, 2, 1).color(0.4, 0.9, 1).out(o1)

scanOsc(() => 6 + (0.01 * Math.sin(time * 0.3)) / 120, 120, 0, 0).color(0.5, 1, 0.6).out(o2)

const LINES = [8, 16, 32, 64]
scanOsc(2.25, () => LINES[Math.floor(time / 2) % 4], 2, 2).color(1, 0.5, 0.8).out(o3)

render()
