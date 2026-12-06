// logic modes — the four operators between the same two chains, per channel:
// A = a horizontal triangle (ramps mirrored), B = a radial ramp; folded so the result shows.
//   o0 mode 0 avg · o1 mode 1 min (AND) · o2 mode 2 max (OR) · o3 mode 3 |a − b| (XOR)
await loadScript(window.HYDRA_EURO_URL || 'https://cdn.jsdelivr.net/gh/echophon/hydra-euro@v0.3.0/hydra-euro.js')

const A = () => ramps(1, 1, 0, 0, () => time * 0.05).r()
const B = () => shape(100, 0, 1.5)
const show = (mode, col) => A().logic(B(), mode).fold(3).color(...col)

show(0, [1, 0.7, 0.3]).out(o0)
show(1, [0.4, 1, 0.6]).out(o1)
show(2, [0.4, 0.7, 1]).out(o2)
show(3, [1, 0.5, 0.9]).out(o3)

render()
