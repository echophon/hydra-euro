// resetOsc × Hydra.
//   o0 the sync image: a thresholded osc and noise, made with built-ins
//   o1 resetOsc → modulateScrollY() + colorama(): restarted stripes, wavering down the frame
//   o2 resetOsc reading its own output (o2): each frame's stripes reset the next frame's
//   o3 resetOsc diff()'d with its sync and layered over a voronoi by a key
await loadScript(window.HYDRA_EURO_URL || 'https://cdn.jsdelivr.net/gh/echophon/hydra-euro@v0.4.0/hydra-euro.js')

osc(4, 0.05, 0).rotate(0.3).add(noise(3, 0.1), 0.5).thresh(0.6, 0).out(o0)

resetOsc(o0, 18, 0.5, 48, 1).modulateScrollY(osc(3, 0.1), 0.05).colorama(() => time * 0.02).out(o1)

resetOsc(o2, () => 6 + 3 * Math.sin(time * 0.2), 0.5, 32, 2).add(src(o0).color(0.2, 0.2, 0.2)).out(o2)

voronoi(5, 0.2, 0.3).color(0.3, 0.2, 0.4)
  .layer(resetOsc(o0, 10, 0.5, 48, 3).diff(src(o0)).color(1, 0.7, 0.3).mask(resetOsc(o0, 10, 0.5, 48, 3).diff(src(o0)).key(0.5, 8)))
  .out(o3)

render()
