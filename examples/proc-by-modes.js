// procBy modes — one control at a time on the same colour osc, with a soft moving square as the CV.
//   o0 contrast depth (−2 → 2) · o1 bright depth · o2 hue depth (turns) · o3 sat depth
await loadScript(window.HYDRA_EURO_URL || 'https://cdn.jsdelivr.net/gh/echophon/hydra-euro@v0.5.0/hydra-euro.js')

const src_ = () => osc(12, 0.05, 1.2).rotate(0.4)
const cv = () => shape(4, 0.4, 0.4).rotate(() => time * 0.2)
const sw = (a) => () => a * Math.sin(time * 0.6)

src_().procBy(cv(), sw(2)).out(o0)
src_().procBy(cv(), 0, sw(1)).out(o1)
src_().procBy(cv(), 0, 0, sw(1)).out(o2)
src_().procBy(cv(), 0, 0, 0, sw(3)).out(o3)

render()
