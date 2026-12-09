// dither modes — one argument at a time on a horizontal grey ramp (o0–o2) and a colour ramp set (o3).
//   o0 levels stepping 2 → 3 → 4 → 8, 3 s each (mode 0, size 4)
//   o1 size stepping 1 → 2 → 4 → 8 pixels, 3 s each (levels 2)
//   o2 mode stepping 0 (4×4) → 1 (8×8) → 2 (2×2), 3 s each (levels 2, size 4)
//   o3 ramps() (r = H, g = V, b = 45°) at levels 2: the eight colour corners, dithered between
await loadScript(window.HYDRA_EURO_URL || 'https://cdn.jsdelivr.net/gh/echophon/hydra-euro@v0.5.0/hydra-euro.js')

const step = (list) => () => list[Math.floor(time / 3) % list.length]

ramps().r().dither(step([2, 3, 4, 8]), 4, 0).out(o0)

ramps().r().dither(2, step([1, 2, 4, 8]), 0).out(o1)

ramps().r().dither(2, 4, step([0, 1, 2])).out(o2)

ramps().dither(2, 3, 0).out(o3)

render()
