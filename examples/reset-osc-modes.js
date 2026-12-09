// resetOsc modes — o0 is the sync image; the others are oscillators reset by it.
//   o1 shape cycling every 2 s: sine → triangle → saw → square (all start at 0 on each edge)
//   o2 gate toggling every 2 s: off = the wave runs through the shapes; on = held at 0 inside
//   o3 th sweeping 0.1 → 0.9 over a soft-edged sync: the reset point moves through each blur
await loadScript(window.HYDRA_EURO_URL || 'https://cdn.jsdelivr.net/gh/echophon/hydra-euro@v0.5.0/hydra-euro.js')

shape(5, 0.28, 0.15).rotate(() => time * 0.2)
  .add(shape(100, 0.1, 0.15).scrollX(() => 0.3 * Math.sin(time * 0.4)))
  .out(o0)

resetOsc(o0, 16, 0.5, 48, () => Math.floor(time / 2) % 4).color(1, 0.6, 0.2).out(o1)

resetOsc(o0, 12, 0.5, 48, 1, () => Math.floor(time / 2) % 2).color(0.4, 0.9, 1).out(o2)

resetOsc(o0, 12, () => 0.5 + 0.4 * Math.sin(time * 0.5), 48, 2).color(1, 0.5, 0.8).out(o3)

render()
