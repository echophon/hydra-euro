// bits modes — on a 2D ramp (gradient(0): x in red, y in green), one argument at a time.
//   o0 order 0 → 5 (identity, swaps, reversed), 1.5 s each · o1 op 1 AND / 2 OR / 3 XOR with mask 5
//   o2 XOR with the mask counting 0 → 7 · o3 alu op 0 → 7 between the ramp and a radial ramp
await loadScript(window.HYDRA_EURO_URL || 'https://cdn.jsdelivr.net/gh/echophon/hydra-euro@v0.5.0/hydra-euro.js')

gradient(0).bits(() => Math.floor(time / 1.5) % 6).out(o0)

gradient(0).bits(0, () => 1 + Math.floor(time / 1.5) % 3, 5).out(o1)

gradient(0).bits(0, 3, () => Math.floor(time) % 8).out(o2)

gradient(0).alu(shape(100, 0, 1.5), () => Math.floor(time / 1.5) % 8).out(o3)

render()
