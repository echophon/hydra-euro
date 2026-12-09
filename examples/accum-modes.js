// accum modes — the value drawn as a bar's position (left → right = 0 → 1).
//   o0 rate 0.2 (number), wrap 1: a steady sawtooth · o1 rate () => sine: reverses smoothly, never jumps
//   o2 wrap 0.25: four times as often · o3 audio-free stepped rate: speeds switch every 2 s, position continuous
await loadScript(window.HYDRA_EURO_URL || 'https://cdn.jsdelivr.net/gh/echophon/hydra-euro@v0.5.0/hydra-euro.js')

const bar = (v) => shape(4, 0.04, 0.01).scale(1, 0.2, 5).scrollX(() => v() - 0.5)
bar(hydraEuro.accum(0.2, 1)).out(o0)
bar(hydraEuro.accum(() => 0.4 * Math.sin(time), 1)).color(1, 0.6, 0.2).out(o1)
bar(((a) => () => 4 * a())(hydraEuro.accum(0.2, 0.25))).color(0.4, 1, 0.7).out(o2)
bar(hydraEuro.accum(() => [0.05, 0.5, -0.3, 0.2][Math.floor(time / 2) % 4], 1)).color(0.4, 0.7, 1).out(o3)

render()
