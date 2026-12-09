/*!
 * hydra-euro.js — modular (Eurorack-style) video-synthesis operators for Hydra
 * https://hydra.ojack.xyz  (tested against hydra-synth 1.4.0, WebGL1/regl)
 *
 * Every function is a native Hydra chain element (color / combine / src / coord), so it
 * composes with osc, noise, shape, gradient, modulate*, mult, add, layer and out. The modular
 * idea is that everything is a voltage, coordinates included (a ramp at 0.5 V is the screen
 * centre); in Hydra, a colour value 0–1 plays the role of 0–1 V.
 *
 * Operators whose control matters per pixel come in two forms:
 *   .op(x)            color: x is one value per frame (a number or () => …)
 *   .opBy(chain, …)   combine: the chain's luma is a per-pixel control voltage (a patch cable)
 *
 * ─── Waveshaping ────────────────────────────────────────────────────────────
 *   <chain>.fold(freq, phase, spread)                            color
 *       The analog frequency doubler (wavefolder / mirror stages of video-synth modules), as
 *       T(freq·x + phase) with T(x) = 1 − |1 − 2·fract(x)|: the classic doubler extended
 *       periodically. n chained doublers equal freq = 2^(n−1), so freq is a continuous
 *       multiplier: 0.5 = passthrough, 1 = one doubler, 16 = five cascaded doublers.
 *       Ramps become bars, radial gradients become concentric rings, a camera becomes a
 *       topographic multi-solarize. Increasing phase scrolls every ring seamlessly.
 *       spread 0 folds each channel; spread 1 folds luma into R, G, B at freq, freq/2,
 *       freq/4 (/1 /2 /4 outputs). Alpha passes through.
 *   <chain>.foldBy(cv, depth, freq, fm, spread)                  combine
 *       Same, with a per-pixel control voltage from the cv chain's luma (centred on 0.5):
 *       phase += depth·(cv − 0.5); freq ·= 1 + fm·(2cv − 1).
 *       e.g. gradient().foldBy(osc(10, 0.1), 0.5, 6)
 *
 * ─── Oscillators ────────────────────────────────────────────────────────────
 *   scanOsc(freq, lines, lock, shape, fps)                       src
 *       A beam-time VCO (as on video-synth oscillator modules). The picture is read
 *       as a raster of `lines` scan lines (0 = one per pixel row); freq is in cycles per
 *       scan line, and the phase runs on through the raster like the beam does.
 *         lock 0 free:     phase freq·(L + x + N·frame). The pattern crawls fract(freq·N)
 *                          cycles per frame (N = lines). The crawl is computed exactly in
 *                          JS, so it doesn't drift however long the patch runs.
 *         lock 1 H-locked: phase freq·x. Resets every line, giving still vertical bars.
 *         lock 2 V-locked: phase freq·(L + x). Resets every frame; bars slope by
 *                          fract(freq) per line, so freq = m/lines gives m near-horizontal bars.
 *       Coarse `lines` (e.g. 24) shows the raster: sloped bars become steps.
 *       shape: 0 sine, 1 triangle, 2 saw, 3 square. Output is grey, alpha 1.
 *       A source like osc: per-pixel FM is .modulateScrollX(chain, amt) (linear FM, as on an analog video oscillator),
 *       and an oscillator module's pedestal/multiply/gain is .brightness()/.contrast()/.thresh().
 *
 *   resetOsc(tex, freq, th, taps, shape, gate)                   src (reads an output)
 *       An oscillator hard-synced by a picture (an oscillator's reset input). Along
 *       each scan line, every rising crossing of tex's luma through th restarts the wave,
 *       so the waveform starts fresh at every left edge of every shape. freq is in cycles
 *       per frame width. With no edge to the left, the line start is the reset (H-locked).
 *       gate 1 holds the output at 0 while the sync image is above th (an oscillator's gate mode).
 *       The search looks up to `taps` steps left (≤ 64, spanning the line so far), then
 *       bisects the bracketing step 6 times, so a hard edge is found to 1/64 of a step:
 *       ≤ taps + 6 reads. shape: 0 sine · 1 triangle · 2 saw · 3 square, all 0 at reset.
 *       tex is a rendered output or source: shape(4).out(o1); resetOsc(o1, 30).out(o0).
 *       The result chains like osc: .fold(), .key(), .modulateScrollX(), .color().
 *       Along a nearly horizontal anti-aliased edge the sync luma hovers at th, so resets
 *       can flicker into a dotted line on that row, as with an analog comparator. A harder
 *       sync image (shape smoothing ≈ 0, or .thresh()) reduces it.
 *
 * ─── Filters ─────────────────────────────────────────────────────────────────
 *   scanFilter(tex, width, depth, edge, dry, taps, vertical)     src (reads an output)
 *       The Contour / Curtain filter: a causal low-pass along the scan line. Each pixel
 *       sees an exponentially weighted past of its own line (time constant `width`, as
 *       a fraction of the frame width), sampled with `taps` taps (≤ 32) over 3·width.
 *       Off the left edge is blanking (black). HP = x − LP, and edge picks what is added:
 *         0 HP, raw and bipolar · 1 |HP| (both edges) · 2 rising only · 3 falling only
 *       out = dry·x + depth·edge-signal. dry 1 + depth > 0 sharpens / adds edge glow;
 *       edge 0 + depth −1 is the low-pass itself: the analog "smear to the right";
 *       dry 0 gives the edge signal alone (edge 0 is bipolar inside a chain: add
 *       .brightness(0.5) to see it). vertical 1 filters downward instead, which analog
 *       hardware couldn't do without a frame buffer.
 *       tex is a rendered output or source; follow with .fold(), .key(), .colorize().
 *       Sabattier + Mackie lines: src(s0).fold(1.5).out(o1); scanFilter(o1, .005, 2, 1, 1).out()
 *
 * ─── Keys and logic ──────────────────────────────────────────────────────────
 *   <chain>.key(th, gain, outline)                               color
 *       The linear key: k = clamp(½ + gain·(luma − th)). gain 1 is fully soft,
 *       64 nearly hard; a negative gain inverts the key (alpha too). outline 1 rectifies
 *       it into a contour line of width ≈ 2/|gain| around luma = th + ½/gain. Output vec4(k, k, k, k), so it works directly as
 *       a .mask() input (luma) or through .layer() (alpha). The fill is left to Hydra:
 *       fg.mask(<chain>.key(…))  ·  bg.layer(fg.mask(<chain>.key(…))).
 *   <chain>.keyBy(cv, th, gain, depth, outline)                  combine
 *       Same, with the threshold displaced per pixel by the cv chain's luma:
 *       th + depth·(cv − 0.5). The threshold is displaced by another video
 *       signal.
 *   <chain>.hv(mode, curve, pair)                                color
 *       Analog logic on the chain's own r (H) and g (V) channels, centred and folded
 *       so 0 = centre, 1 = edge: h = |2r−1|^curve, v = |2g−1|^curve. pair picks other
 *       inputs (v0.5.0): 0 r, g (default) · 1 g, b · 2 r, b.
 *         mode 0 avg (h+v)/2 (diamond; circle with curve 2) · 1 min, AND (cross)
 *              2 max, OR (square) · 3 |h−v|, XOR (X shape)
 *       gradient() carries x in r and y in g, so gradient().hv(…) is a shape signal;
 *       follow it with .key() to cut, or .fold() for concentric copies.
 *   <chain>.logic(other, mode)                                   combine
 *       The same operators between two chains, per channel: 0 avg · 1 min AND ·
 *       2 max OR · 3 |a−b| XOR · 4 diff (a−b)/2+½ · 5 mix (see v0.4.0 below). Alpha = max.
 *
 * ─── Ramps and motion ───────────────────────────────────────────────────────
 *   ramps(mirror, curve, angle, edge, x, y)                      src
 *       A video synth's ramp generator + angle rotation: r = H, g = V (0 at the left / top),
 *       b = H and V blended at a nominal angle in degrees (0 = H, 90 = V, 180 = 1 − H,
 *       270 = 1 − V, continuous in between: Angles' fixed ratios, filled in).
 *         mirror 1 folds H into a triangle (peak 1 at the centre), mirror 2 folds both
 *         curve   exponent on both ramps (<1 log-like, brightens; >1 exp-like, darkens)
 *         edge    what a ramp does past the frame, as a scroll generator: 0 wrap (sawtooth) ·
 *                 1 mirror (a canvas twice the size) · 2 blank (black)
 *         x, y    phase offsets of the H and V ramps (the scroll position): patch
 *                 hydraEuro.scrolls(…).x / .y here. Use these rather than .scroll(): Hydra's
 *                 scroll*() and repeat*() wrap coordinates with fract() themselves, so the
 *                 mirror and blank edges would never be reached. .scale() and .rotate()
 *                 don't wrap, so the edge modes apply after them.
 *       A drop-in for gradient() in front of .hv(), .polar(), .remap(), .fold(); .b() takes the
 *       angled ramp alone. One difference: the edge mode applies to any coordinate past 0…1,
 *       so for the aspect stretch .scale(1, () => height / width, 1) use gradient(), which
 *       passes it through, or ramps' edge wraps it into blocks.
 *   hydraEuro.scrolls(mode, speed, depth) → { x, y }               JS helper
 *       A scroll generator's motion paths as per-frame functions, for any float argument:
 *       ramps(0, 1, 45, 1, m.x, m.y), .fold(8, m.x), .rotate(m.x). speed in cycles per second
 *       (a number or () => …), depth = amplitude (default 0.5). x and y are centred on 0.
 *         'H' 'V' 'HV'  linear drift (sawtooth from −depth to +depth)
 *         'O'   orbit: cosine / sine, x scaled by height/width so it's round on screen
 *         'PP'  bounce: triangle in x, sine in y (the "DVD logo")
 *         'C'   a square path with slow-out / slow-in at each corner (slewed trapezoid)
 *         'J'   polar: an orbit whose radius breathes (a rosette)
 *         'R'   random, smoothly interpolated · 'RH' random, held (sample and hold)
 *
 * ─── Coordinates as signals ─────────────────────────────────────────────────
 *   <chain>.remap(coords, amount)                                combineCoord
 *       Reads the chain at the *absolute* position given by the coords chain's (r, g):
 *       st' = mix(st, coords.rg, amount). The modular patch from processed ramps into a shape
 *       generator's H/V inputs. gradient() carries (x, y), so remap(gradient()) is the
 *       identity, and any colour function applied to it becomes a coordinate warp:
 *       src(s0).remap(gradient().fold(1)) mirrors into 2×2 tiles, .remap(gradient().polar())
 *       unwraps into polar coordinates. Built-in modulate() adds an offset instead;
 *       remap equals .modulate(coords.sub(gradient()), amount).
 *   <chain>.polar(dir, cx, cy)                                   color
 *       Converts a ramp pair carried in (r, g) between cartesian and polar (a coordinate mapper; scrolls mode J):
 *         dir 0: (x, y) → (radius, angle): r = 2·|p − c| (1 at mid-edge), g = angle/2π + ½
 *         dir 1: (radius, angle) → (x, y), the inverse
 *       b and alpha pass through. As on analog video hardware, a non-square frame makes circles
 *       ellipses; for true circles, scale x first: gradient().scale(1, () => height / width, 1).
 *       Angle runs clockwise on screen (Hydra's y points down) and wraps at 9 o'clock.
 *
 * ─── Colour ──────────────────────────────────────────────────────────────────
 *   <chain>.ribbons(lo, hi, rot, soft)                           color
 *       The Ribbons 3-bit digitizer with the Octal sequencer's rotation. Luma between lo and
 *       hi is cut into 8 bands; the band index, rotated by rot (mod 8), is written out as
 *       bits: R = fours, G = twos, B = ones, the "instant colour bar effect". Alpha is the
 *       window key (1 inside lo…hi). soft 0 gives hard bands; up to 1 blends each band
 *       into the next. A .fold() before it multiplies the bands.
 *   <chain>.toYIQ()  /  <chain>.fromYIQ()                        color
 *       NTSC YIQ, as in a video colour processor: (Y, I + ½, Q + ½) in r, g, b, unipolar so it survives an
 *       8-bit buffer. Process luma and chroma separately in between: .r() is luma alone;
 *       .toYIQ().fold(3).fromYIQ() folds all three. fromYIQ is the exact inverse.
 *   <chain>.iq(turn, sat, di, dq)                                color
 *       Rotates chroma by `turn` (in turns), scales it by sat, and offsets it by (di, dq),
 *       keeping luma Y exact. Unlike hue() (HSV), a hue cycle doesn't change brightness.
 *   <chain>.chromaKey(i0, q0, size, fringe)                      color
 *       A polar chroma keyer: a soft square window around (i0, q0) in the IQ plane; selected colours
 *       get alpha 0, so bg.layer(fg.chromaKey()) is a green screen. Defaults target pure
 *       green (−0.274, −0.523); size is the window's half-width and fringe its soft edge.
 *       rgb passes through, and alpha is multiplied. I and Q scale with brightness, so aim the
 *       key at the real screen colour: .chromaKey(...hydraEuro.iqOf(0.1, 0.75, 0.15), 0.1, 0.05).
 *   hydraEuro.iqOf(r, g, b) → [i, q]                              JS helper
 *       The chroma of an RGB colour (0–1), for chromaKey's (i0, q0) or iq's (di, dq).
 *
 * ─── v0.4.0: colour, compositing, bits, scrambling, line feedback ────────────
 *   <chain>.lumaHue(hue, spread, sat, colorize)                  color
 *       A luma-to-hue colorizer: chroma turns by hue + spread·(luma − ½) turns, so each
 *       brightness level gets its own hue; luma (YIQ) is kept exactly. spread 1 = one turn
 *       from black to white. colorize 1 replaces the chroma first with a fixed one of size
 *       Y·(1 − Y), so a grey picture becomes a luma rainbow while black and white stay put.
 *       Extends .iq (a uniform turn): spread 0 is .iq(hue, sat).
 *   <chain>.compose(B, mode, key)                                combine
 *       The Porter-Duff compositor. A = this chain, B = the argument. key 1 (default) keys
 *       each side by its own luma, as a video keyer does; key 0 uses alpha (after .key(),
 *       .chromaKey(), .ribbons()). Modes: 0 clear · 1 A · 2 B · 3 A over B · 4 B over A
 *       · 5 A in B · 6 B in A · 7 A out B · 8 B out A · 9 A atop B · 10 B atop A · 11 xor.
 *       Inputs are straight colour; the output is premultiplied (the composite over black),
 *       alpha = coverage. Hard alpha keys recompose cleanly (feedback, nesting); luma keys
 *       re-key by brightness each time, so a luma-keyed loop darkens fast.
 *       Hydra's layer() ≈ mode 3 and mask() ≈ mode 5; the other modes were missing.
 *   <chain>.bits(order, op, mask)                                color
 *       A 3-bit digitizer per channel (8 levels) with the bits reordered: order 0–5 picks one
 *       of the six orders of (b2 b1 b0): 0 as is · 1 b2 b0 b1 · 2 b1 b2 b0 · 3 b1 b0 b2
 *       · 4 b0 b2 b1 · 5 reversed. Then op 0 none · 1 AND · 2 OR · 3 XOR with the 3-bit mask,
 *       and back to 0–1 (level/7). A ramp becomes reshuffled stairs; XOR 7 inverts.
 *       Alpha passes. Unlike .ribbons (bits → R, G, B) this keeps each channel's staircase.
 *   <chain>.alu(B, op)                                           combine
 *       A 3-bit ALU per channel between two chains: 0 ADD · 1 SUB (mod 8) · 2 AND · 3 OR
 *       · 4 XOR · 5 NAND · 6 NOR · 7 XNOR. Two oscs at right angles XORed = a plaid.
 *   <chain>.wrapShift(shift, logic)                              color
 *       A comparator with a ramp shifter. logic 0: fract(x − shift) per channel, the one
 *       wrap-around value operator (on a ramp it scrolls the ramp but keeps its gradient;
 *       elsewhere it is a wrapping waveshaper). logic 2: the raw comparators step(shift, x).
 *       logic 1: comparators combined across channels: R = AND, G = OR, B = XOR.
 *   <chain>.wrapShiftBy(cv, shift, depth, logic)                 combine
 *       Same, with the threshold displaced per pixel: shift + depth·(luma(cv) − ½).
 *   <chain>.lineScramble(mode, depth, decode, seed, lines)       coord
 *       Pay-TV line scrambling: each of `lines` scan lines gets a hashed offset h.
 *         mode 0 cut-and-rotate x' = fract(x + depth·h − decode) · 1 sawtooth shear (h = line/lines)
 *         mode 2 line delay: x' = x − (k·depth − decode), k ∈ {0, 1, 2} (lines move right)
 *       Lines whose offset equals decode snap back. seed picks the pattern; an integer that
 *       changes per frame is a rolling key: () => Math.floor(time * 25). As for any coord
 *       function, .rotate() after it in the chain turns the scan lines themselves.
 *   <chain>.lineScrambleColor(mode, hue, invert, seed, lines)    color
 *       The colour half, hashing the same lines: chroma turns by hue × the line's offset (k
 *       for mode 2: a mistuned delay's hue error), and invert n > 0 inverts alternate bands
 *       of 2^(n−1) lines. Pair it with lineScramble using the same mode, seed and lines.
 *   <chain>.waveshape(mode, gain)                                color
 *       Waveshapers for 0–1 signals, per channel: 0 sine (S-curve) · 1 antisine 2t − sine
 *       · 2 exponential t² · 3 logarithmic 2t − t² · 4 trapezoid (slope gain, flat tops)
 *       · 5 antitrapezoid 2t − trapezoid (folds once gain > 2) · 6 asymmetric fold
 *       · 7 curve t^gain. Best after .fold() or a mirrored ramp.
 *   howlround(tex, zoom, decay, inject, drift, shift, taps, lines)    src (reads an output)
 *       Line-to-line feedback inside one frame: each scan line adds a magnified (zoom),
 *       decayed, hue-turned (drift turns per line) and shifted copy of the line above, so
 *       images fan out down the screen. Computed as the sum over the last taps lines (≤ 64)
 *       at a pitch of 1/lines. Above the frame is black. Read its own output (howlround(o0)
 *       → o0) for frame and line feedback together. inject·(1 − decay^taps)/(1 − decay)
 *       is the total gain: keep it near 1–2.
 *   scanEnhance(tex, enhance, ring, bias, smear, blowout, width, taps)    src (reads an output)
 *       An overdriven video enhancer along the scan line. LP = causal low-pass as in
 *       scanFilter (width, taps); peaking x + ring·(x − LP); smear mixes toward LP; drive
 *       ×2^(6·enhance) around grey, with bias; a tanh soft clip that fades in with drive
 *       (enhance 0 is linear); highlights above 1 − blowout trail off to the right.
 *       In a feedback loop keep (1 + ring)·(1 − new-input share) < 1.
 *   <chain>.procBy(cv, contrast, bright, hue, sat)               combine
 *       A proc amp with per-pixel control voltages: m = luma(cv) − ½, and each argument is a
 *       depth: gain 1 + 2·contrast·m, offset bright·m, chroma turn hue·m turns, saturation
 *       1 + 2·sat·m. Luma-exact (YIQ). A picture into its own contrast = solarization.
 *   meshWarp(tex, disp, amount, res)                             src (reads two outputs)
 *       A vertex-mesh warp: disp's (r, g) − ½ is read only at the vertices of a res × res mesh
 *       and interpolated between them, so the warp is piecewise linear with visible facets.
 *       Reads of tex wrap like src(). src(tex).modulate(disp.pixelate(res, res), amount)
 *       is the stepped, stock-Hydra version.
 *   hydraEuro.accum(rate, wrap) → () => v                        JS helper
 *       An integrator for any float argument: v += rate·dt once per frame (however many
 *       arguments call it), wrapped to [0, wrap) (wrap 0 = unbounded). rate is a number or
 *       () => …, per second. () => time * speed() jumps when speed changes; this doesn't.
 *   .logic modes 4 and 5: 4 = biased difference (a − b)/2 + ½ · 5 = fixed mixes:
 *       R (avg + diff + min)/3, G (avg + min + xor)/3, B (avg + diff + xor)/3.
 *
 * ─── v0.5.0: per-pixel twins, chroma-plane shapes, dither, delays, fold cascades ─
 *   <chain>.lumaHueBy(cv, depth, spread, sat)                    combine
 *       lumaHue with the hue set per pixel by the cv chain's luma: chroma turns by
 *       depth·(luma(cv) − ½) + spread·(Y − ½) turns (a hue angle taken from any signal).
 *       spread 0 is a pure CV-driven hue turn; luma is kept exactly. A grey picture has no
 *       chroma to turn: colorize it first with .lumaHue(0, 0, 1, 1).
 *   <chain>.chromaKeyBy(cv, depth, size, fringe)                 combine
 *       chromaKey with the key colour set per pixel: (i0, q0) = depth·(cv.rg − ½), so a wipe
 *       or a shape sweeps the keyed colour across the frame. depth 1 reads cv.rg the way
 *       .toYIQ() writes I + ½, Q + ½: a fixed colour is solid(i0 + .5, q0 + .5)
 *       (hydraEuro.iqOf). Saturated greens and magentas (|q| > ½) need depth > 1. Same IQ
 *       plane and soft square window as chromaKey; the hardware window's shape (square,
 *       diamond, round) and colourspace are an open question in the research notes.
 *   .hv(mode, curve, pair) pair 1: after .toYIQ(), g and b carry (I + ½, Q + ½), so
 *       .toYIQ().hv(mode, curve, 1) evaluates the shape on the chroma plane: a chroma key
 *       of any of hv's shapes (0 = neutral grey, 1 = the most saturated colours).
 *   <chain>.dither(levels, size, mode)                           color
 *       Ordered (Bayer) dither: each channel is quantised to `levels` levels (2 = one bit,
 *       8 colours), with the rounding threshold taken from a Bayer matrix tiled in screen
 *       pixels (gl_FragCoord), so flat areas become fixed crosshatch patterns rather than
 *       bands. size = the matrix cell in pixels (1 = finest; match a .pixelate() before it).
 *       mode 0 4×4 matrix (17 tones per step) · 1 8×8 (65 tones) · 2 2×2 (5, coarse
 *       crosshatch). Alpha passes through. Inside a feedback loop a fixed threshold can't
 *       decay a pixel below its level, so the loop freezes: dither after the loop instead.
 *   phaser(tex, yPhase, iPhase, qPhase, yDisp, iDisp, qDisp, flip)   src (reads an output)
 *       A per-channel horizontal delay line in YIQ: Y, I and Q each pass through their own
 *       delay, phase + disp·value, where value is that channel's own value at the pixel
 *       (Y, I + ½, Q + ½: unipolar, as a 10-bit video channel). Phases and disps are in frame
 *       widths; every delay moves its channel to the right. flip is a 3-bit mask that inverts a
 *       channel before its delay line (4 = Y → 1 − Y, 2 = I → −I, 1 = Q → −Q); the delay
 *       is still computed from the uninverted value. Reads wrap like src(). 4 reads.
 *       Fade towards black or white: .blend(solid(0, 0, 0), a) / .blend(solid(1, 1, 1), a)
 *       (chroma fades to neutral either way). Example: phaser(o1, 0, 0.03, 0.03, 0, 0.08, 0.08).
 *   <chain>.foldChain(freq, phase, route, stages)                color
 *       A cascade of `stages` (1–6) doublers T(x) = 1 − |1 − 2·fract(x)| after an input gain
 *       freq, with phase added or subtracted before each stage. route picks the routing, one
 *       base-3 digit per stage, stage 1 the lowest: 0 off · 1 +phase · 2 −phase, so 0…3^stages − 1
 *       (243 routings for 5 stages). route 1 (phase into stage 1 only) equals
 *       .fold(freq·2^(stages−1), phase·2^(stages−1)); every other routing is one fold can't
 *       express: rings that scroll at different rates, or split and rejoin. e.g. route 3 =
 *       stage 2 only, 121 = +phase everywhere, 2 + 3 = 5 = −stage 1 +stage 2. Per channel;
 *       alpha passes. 5 stages is the classic doubler bank; the 6-stage variant rests on a
 *       manual that isn't published yet, so treat stage 6 as a guess.
 *   <chain>.foldMix(B, stages, mode, centre)                     combine
 *       A rectifier → mixer cascade: `stages` (1–6) full-wave rectifiers with the B chain mixed
 *       in after each one but the last: x = R(A); repeat x = R(M(x, B)). mode 0 avg (x + B)/2
 *       · 1 add x + B · 2 sub x − B. Every fold boundary moves with the B picture, where
 *       foldChain's phase moves them all at once. R(x) = |1 − 2·fract(x − centre + ½)| is 0 at
 *       centre and 1 half a unit away, periodic, so add/sub sums fold back into 0–1. The
 *       hardware's rectifier centre (0.5 or 0) and its over-range behaviour are unknown:
 *       centre 0.5 (default) folds like .fold, centre 0 is a plain |x| near zero.
 *
 * Load in the editor (served by jsDelivr from a tagged GitHub release):
 *   await loadScript('https://cdn.jsdelivr.net/gh/echophon/hydra-euro@v0.5.0/hydra-euro.js')
 * loadScript resolves even when the URL fails to load, so check that
 * `hydraEuro.version` exists afterwards.
 */
;(() => {
  const NAME = 'hydra-euro'
  const VERSION = '0.5.0'
  const fail = (msg) => { throw new Error(`${NAME}: ${msg}`) }

  const G = window
  if (typeof G.setFunction !== 'function' || typeof G.osc !== 'function') {
    fail('Hydra globals not found (setFunction/osc). Load this inside the Hydra editor or a makeGlobal embed.')
  }
  // NB (hydra-synth 1.4): function-valued *defaults* in setFunction are pasted into the GLSL as
  // text and break compilation, so every default here is a plain number.

  // T(x) = 1 − |1 − 2·fract(x)| applied to vec3 x (shared by fold and foldBy)
  const FOLD_BODY = `
      vec3 x;
      if (spread > 0.5) {
        float l = dot(_c0.rgb, vec3(0.299, 0.587, 0.114));
        x = l * f * vec3(1.0, 0.5, 0.25) + ph;
      } else {
        x = _c0.rgb * f + ph;
      }
      return vec4(1.0 - abs(1.0 - 2.0 * fract(x)), _c0.a);`

  setFunction({
    name: 'fold',
    type: 'color',
    inputs: [
      { type: 'float', name: 'freq', default: 4 },
      { type: 'float', name: 'phase', default: 0 },
      { type: 'float', name: 'spread', default: 0 },
    ],
    glsl: `
      float f = freq, ph = phase;` + FOLD_BODY,
  })

  setFunction({
    name: 'foldBy',
    type: 'combine',
    inputs: [
      { type: 'float', name: 'depth', default: 0.5 },
      { type: 'float', name: 'freq', default: 4 },
      { type: 'float', name: 'fm', default: 0 },
      { type: 'float', name: 'spread', default: 0 },
    ],
    glsl: `
      float cv = dot(_c1.rgb, vec3(0.299, 0.587, 0.114));
      float ph = depth * (cv - 0.5);
      float f = freq * (1.0 + fm * (2.0 * cv - 1.0));` + FOLD_BODY,
  })

  // ─── scanOsc ──────────────────────────────────────────────────────────────
  // The src shader takes the free-running crawl as a uniform (crawl, in cycles, already
  // wrapped to [0,1)), so GLSL never multiplies by a growing frame count.
  setFunction({
    name: '_euroScanOsc',
    type: 'src',
    inputs: [
      { type: 'float', name: 'freq', default: 8 },
      { type: 'float', name: 'lines', default: 0 },
      { type: 'float', name: 'lock', default: 0 },
      { type: 'float', name: 'shape', default: 0 },
      { type: 'float', name: 'crawl', default: 0 },
    ],
    glsl: `
      float N = lines > 0.5 ? floor(lines) : resolution.y;
      float L = floor(_st.y * N);                  // scan line index from the top (Hydra's _st.y is 0 at the top)
      float ph;
      if (lock > 0.5 && lock < 1.5) ph = freq * _st.x;
      else {
        // fract(freq·L) first: keeps the integer part out of fp32
        ph = fract(fract(freq) * L) + freq * _st.x;
        if (lock < 0.5) ph += crawl;
      }
      ph = fract(ph);
      float w = shape < 0.5 ? 0.5 - 0.5 * cos(6.2831853 * ph)
              : shape < 1.5 ? 1.0 - abs(1.0 - 2.0 * ph)
              : shape < 2.5 ? ph
              : step(0.5, ph);
      return vec4(vec3(w), 1.0);`,
  })

  // Hydra calls function arguments once per frame; resolve one to a number.
  const val = (v) => (typeof v === 'function' ? v({ time: G.time, bpm: G.bpm }) : v)
  const fract = (x) => x - Math.floor(x)

  G.scanOsc = (freq = 8, lines = 0, lock = 0, shape = 0, fps = 60) => {
    // fract(freq·N) is the drift per frame; fract(drift·frame) in float64 stays exact.
    const crawl = () => {
      const f = val(freq), n = val(lines), N = n > 0.5 ? Math.floor(n) : G.height
      return fract(fract(f * N) * Math.floor(val(fps) * G.time))
    }
    return G._euroScanOsc(freq, lines, lock, shape, crawl)
  }

  // Default texture for sampler inputs: Hydra's first output
  const H = G.hydraSynth || G._hydra
  const out0 = (H && H.o && H.o[0]) || G.o0
  const out1 = (H && H.o && H.o[1]) || G.o1

  // ─── resetOsc (oscillator reset by an image) ────────────────────
  setFunction({
    name: 'resetOsc',
    type: 'src',
    inputs: [
      { type: 'sampler2D', name: 'tex', default: out0 },
      { type: 'float', name: 'freq', default: 20 },
      { type: 'float', name: 'th', default: 0.5 },
      { type: 'float', name: 'taps', default: 32 },
      { type: 'float', name: 'shape', default: 0 },
      { type: 'float', name: 'gate', default: 0 },
    ],
    glsl: `
      const vec3 LW = vec3(0.299, 0.587, 0.114);
      float K = clamp(floor(taps), 1.0, 64.0);
      float dx = max(_st.x / K, 1.0 / resolution.x);
      float here = dot(texture2D(tex, _st).rgb, LW);
      float prev = here, dist = _st.x;       // no edge: reset at the line start (H-locked)
      for (int k = 1; k <= 64; k++) {
        if (float(k) > K || float(k) * dx > _st.x + 1e-6) break;
        float x1 = _st.x - float(k) * dx;
        float l = dot(texture2D(tex, vec2(x1, _st.y)).rgb, LW);
        if (l < th && prev >= th) {
          // the crossing is in [x1, x1 + dx]: below th at a, at/above th at b. Bisect.
          float a = x1, b = x1 + dx;
          for (int j = 0; j < 6; j++) {
            float m = 0.5 * (a + b);
            if (dot(texture2D(tex, vec2(m, _st.y)).rgb, LW) < th) a = m; else b = m;
          }
          dist = _st.x - 0.5 * (a + b);
          break;
        }
        prev = l;
      }
      float ph = fract(freq * dist);
      float w = shape < 0.5 ? 0.5 - 0.5 * cos(6.2831853 * ph)
              : shape < 1.5 ? 1.0 - abs(1.0 - 2.0 * ph)
              : shape < 2.5 ? ph
              : step(0.5, ph);
      if (gate > 0.5 && here >= th) w = 0.0;
      return vec4(vec3(w), 1.0);`,
  })

  // ─── scanFilter (Contour / Curtain) ───────────────────────────────────────
  setFunction({
    name: 'scanFilter',
    type: 'src',
    inputs: [
      { type: 'sampler2D', name: 'tex', default: out0 },
      { type: 'float', name: 'width', default: 0.02 },
      { type: 'float', name: 'depth', default: 1 },
      { type: 'float', name: 'edge', default: 1 },
      { type: 'float', name: 'dry', default: 1 },
      { type: 'float', name: 'taps', default: 12 },
      { type: 'float', name: 'vertical', default: 0 },
    ],
    glsl: `
      // "earlier on the beam": left along the line, or up (Hydra's _st.y is 0 at the top)
      vec2 dir = vertical > 0.5 ? vec2(0.0, -1.0) : vec2(-1.0, 0.0);
      float K = clamp(floor(taps), 1.0, 32.0);
      float wd = max(width, 1e-4);
      float d = max(3.0 * wd / K, 1.0 / resolution.x);
      vec4 x0 = texture2D(tex, _st);
      vec3 acc = x0.rgb;
      float ws = 1.0;
      for (int k = 1; k <= 32; k++) {
        if (float(k) > K) break;
        vec2 p = _st + dir * d * float(k);
        float w = exp(-float(k) * d / wd);
        vec3 sm = (p.x < 0.0 || p.y < 0.0) ? vec3(0.0) : texture2D(tex, p).rgb; // blanking is black
        acc += w * sm;
        ws += w;
      }
      vec3 hp = x0.rgb - acc / ws;
      vec3 e = edge < 0.5 ? hp : edge < 1.5 ? abs(hp) : edge < 2.5 ? max(hp, 0.0) : max(-hp, 0.0);
      return vec4(dry * x0.rgb + depth * e, x0.a);`,
  })

  // ─── key / keyBy ──────────────────────────────────────────────────────────
  const KEY_BODY = `
      float x = dot(_c0.rgb, vec3(0.299, 0.587, 0.114));
      float kr = 0.5 + gain * (x - t);
      float k = outline > 0.5 ? clamp(1.0 - abs(kr - 1.0), 0.0, 1.0) : clamp(kr, 0.0, 1.0);
      return vec4(k);`

  setFunction({
    name: 'key',
    type: 'color',
    inputs: [
      { type: 'float', name: 'th', default: 0.5 },
      { type: 'float', name: 'gain', default: 8 },
      { type: 'float', name: 'outline', default: 0 },
    ],
    glsl: `
      float t = th;` + KEY_BODY,
  })

  setFunction({
    name: 'keyBy',
    type: 'combine',
    inputs: [
      { type: 'float', name: 'th', default: 0.5 },
      { type: 'float', name: 'gain', default: 8 },
      { type: 'float', name: 'depth', default: 0.5 },
      { type: 'float', name: 'outline', default: 0 },
    ],
    glsl: `
      float t = th + depth * (dot(_c1.rgb, vec3(0.299, 0.587, 0.114)) - 0.5);` + KEY_BODY,
  })

  // ─── hv / logic (analog logic) ────────────────────────────────────────────────────
  setFunction({
    name: 'hv',
    type: 'color',
    inputs: [
      { type: 'float', name: 'mode', default: 0 },
      { type: 'float', name: 'curve', default: 1 },
      { type: 'float', name: 'pair', default: 0 },
    ],
    glsl: `
      vec2 s = pair < 0.5 ? _c0.rg : pair < 1.5 ? _c0.gb : _c0.rb;
      vec2 p = pow(abs(2.0 * s - 1.0), vec2(max(curve, 0.01)));
      float o = mode < 0.5 ? 0.5 * (p.x + p.y)
              : mode < 1.5 ? min(p.x, p.y)
              : mode < 2.5 ? max(p.x, p.y)
              : abs(p.x - p.y);
      return vec4(vec3(o), 1.0);`,
  })

  setFunction({
    name: 'logic',
    type: 'combine',
    inputs: [{ type: 'float', name: 'mode', default: 1 }],
    glsl: `
      vec3 a = _c0.rgb, b = _c1.rgb;
      vec3 avg = 0.5 * (a + b), mn = min(a, b), xr = abs(a - b), df = 0.5 * (a - b) + 0.5;
      vec3 o = mode < 0.5 ? avg
             : mode < 1.5 ? mn
             : mode < 2.5 ? max(a, b)
             : mode < 3.5 ? xr
             : mode < 4.5 ? df
             : vec3((avg.r + df.r + mn.r) / 3.0, (avg.g + mn.g + xr.g) / 3.0, (avg.b + df.b + xr.b) / 3.0);
      return vec4(o, max(_c0.a, _c1.a));`,
  })

  // ─── ramps (ramp generator + angle) ───────────────────────────────────────
  setFunction({
    name: 'ramps',
    type: 'src',
    inputs: [
      { type: 'float', name: 'mirror', default: 0 },
      { type: 'float', name: 'curve', default: 1 },
      { type: 'float', name: 'angle', default: 45 },
      { type: 'float', name: 'edge', default: 0 },
      { type: 'float', name: 'x', default: 0 },
      { type: 'float', name: 'y', default: 0 },
    ],
    glsl: `
      vec2 p = _st + vec2(x, y);
      vec2 w = edge < 0.5 ? fract(p) : edge < 1.5 ? 1.0 - abs(1.0 - mod(p, 2.0)) : clamp(p, 0.0, 1.0);
      float inside = edge > 1.5 ? step(0.0, p.x) * step(p.x, 1.0) * step(0.0, p.y) * step(p.y, 1.0) : 1.0;
      if (mirror > 0.5) w.x = 1.0 - abs(1.0 - 2.0 * w.x);
      if (mirror > 1.5) w.y = 1.0 - abs(1.0 - 2.0 * w.y);
      w = pow(w, vec2(max(curve, 0.01)));
      float a = mod(angle, 360.0) / 90.0, q = floor(a), t = a - q;
      vec4 P = vec4(w.x, w.y, 1.0 - w.x, 1.0 - w.y);   // H, V, ~H, ~V (Angles' A B C D)
      float m0 = q < 0.5 ? P.x : q < 1.5 ? P.y : q < 2.5 ? P.z : P.w;
      float m1 = q < 0.5 ? P.y : q < 1.5 ? P.z : q < 2.5 ? P.w : P.x;
      return vec4(vec3(w, mix(m0, m1, t)) * inside, 1.0);`,
  })

  // ─── remap / polar ────────────────────────────────────────────────────────
  setFunction({
    name: 'remap',
    type: 'combineCoord',
    inputs: [{ type: 'float', name: 'amount', default: 1 }],
    glsl: `
      return mix(_st, _c0.rg, amount);`,
  })

  setFunction({
    name: 'polar',
    type: 'color',
    inputs: [
      { type: 'float', name: 'dir', default: 0 },
      { type: 'float', name: 'cx', default: 0.5 },
      { type: 'float', name: 'cy', default: 0.5 },
    ],
    glsl: `
      if (dir < 0.5) {
        vec2 p = _c0.rg - vec2(cx, cy);
        return vec4(2.0 * length(p), atan(p.y, p.x) / 6.2831853 + 0.5, _c0.b, _c0.a);
      }
      float a = (_c0.g - 0.5) * 6.2831853;
      return vec4(vec2(cx, cy) + 0.5 * _c0.r * vec2(cos(a), sin(a)), _c0.b, _c0.a);`,
  })

  // ─── ribbons (Ribbons + Octal sequencer) ──────────────────────────────────
  setFunction({
    name: 'ribbons',
    type: 'color',
    inputs: [
      { type: 'float', name: 'lo', default: 0 },
      { type: 'float', name: 'hi', default: 1 },
      { type: 'float', name: 'rot', default: 0 },
      { type: 'float', name: 'soft', default: 0 },
    ],
    glsl: `
      float l = dot(_c0.rgb, vec3(0.299, 0.587, 0.114));
      float u = clamp((l - lo) / max(hi - lo, 1e-4), 0.0, 0.99999) * 8.0;
      float q = floor(u), f = u - q;
      float a = mod(q + floor(rot), 8.0), b = mod(a + 1.0, 8.0);
      vec3 b0 = vec3(floor(a / 4.0), mod(floor(a / 2.0), 2.0), mod(a, 2.0));
      vec3 b1 = vec3(floor(b / 4.0), mod(floor(b / 2.0), 2.0), mod(b, 2.0));
      vec3 c = soft > 0.0 ? mix(b0, b1, smoothstep(1.0 - soft, 1.0, f)) : b0;
      return vec4(c, step(lo, l) * step(l, hi));`,
  })

  // ─── YIQ (colour processor) ─────────────────────────────────────────────────────────
  // NTSC forward matrix; the inverse is computed exactly (not the rounded textbook one)
  const TO_IQ = `
      vec3 c = _c0.rgb;
      float Y = dot(c, vec3(0.299, 0.587, 0.114));
      vec2 iq = vec2(dot(c, vec3(0.596, -0.274, -0.322)), dot(c, vec3(0.211, -0.523, 0.312)));`
  const FROM_IQ = (Y, I, Q) =>
    `vec3(${Y} + 0.956171 * ${I} + 0.621433 * ${Q}, ${Y} - 0.272689 * ${I} - 0.646813 * ${Q}, ${Y} - 1.103744 * ${I} + 1.700623 * ${Q})`

  setFunction({
    name: 'toYIQ',
    type: 'color',
    inputs: [],
    glsl: TO_IQ + `
      return vec4(Y, iq + 0.5, _c0.a);`,
  })

  setFunction({
    name: 'fromYIQ',
    type: 'color',
    inputs: [],
    glsl: `
      float Y = _c0.r, I = _c0.g - 0.5, Q = _c0.b - 0.5;
      return vec4(${FROM_IQ('Y', 'I', 'Q')}, _c0.a);`,
  })

  setFunction({
    name: 'iq',
    type: 'color',
    inputs: [
      { type: 'float', name: 'turn', default: 0 },
      { type: 'float', name: 'sat', default: 1 },
      { type: 'float', name: 'di', default: 0 },
      { type: 'float', name: 'dq', default: 0 },
    ],
    glsl: TO_IQ + `
      float a = 6.2831853 * turn, ca = cos(a), sa = sin(a);
      iq = sat * vec2(ca * iq.x - sa * iq.y, sa * iq.x + ca * iq.y) + vec2(di, dq);
      return vec4(${FROM_IQ('Y', 'iq.x', 'iq.y')}, _c0.a);`,
  })

  // ─── chromaKey (polar chroma key) ─────────────────────────────────────────────
  setFunction({
    name: 'chromaKey',
    type: 'color',
    inputs: [
      { type: 'float', name: 'i0', default: -0.274 },
      { type: 'float', name: 'q0', default: -0.523 },
      { type: 'float', name: 'size', default: 0.2 },
      { type: 'float', name: 'fringe', default: 0.1 },
    ],
    glsl: TO_IQ + `
      vec2 d = abs(iq - vec2(i0, q0));
      float k = clamp((size - max(d.x, d.y)) / max(fringe, 1e-3) + 0.5, 0.0, 1.0);
      return vec4(c, _c0.a * (1.0 - k));`,
  })

  const iqOf = (r, g, b) => [0.596 * r - 0.274 * g - 0.322 * b, 0.211 * r - 0.523 * g + 0.312 * b]

  // ═══ v0.4.0 ═══════════════════════════════════════════════════════════════

  // ─── lumaHue (luma-to-hue colorizer) ─────────────────────────────────────
  setFunction({
    name: 'lumaHue',
    type: 'color',
    inputs: [
      { type: 'float', name: 'hue', default: 0 },
      { type: 'float', name: 'spread', default: 1 },
      { type: 'float', name: 'sat', default: 1 },
      { type: 'float', name: 'colorize', default: 0 },
    ],
    glsl: TO_IQ + `
      iq = mix(iq, vec2(Y * (1.0 - Y), 0.0), clamp(colorize, 0.0, 1.0));   // gamut-safe: black and white stay put
      float a = 6.2831853 * (hue + spread * (Y - 0.5)), ca = cos(a), sa = sin(a);
      iq = sat * vec2(ca * iq.x - sa * iq.y, sa * iq.x + ca * iq.y);
      return vec4(${FROM_IQ('Y', 'iq.x', 'iq.y')}, _c0.a);`,
  })

  // ─── compose (Porter-Duff compositor with luma or alpha keys) ─────────────
  setFunction({
    name: 'compose',
    type: 'combine',
    inputs: [
      { type: 'float', name: 'mode', default: 3 },
      { type: 'float', name: 'key', default: 1 },
    ],
    glsl: `
      const vec3 LW = vec3(0.299, 0.587, 0.114);
      float aA = key > 0.5 ? clamp(dot(_c0.rgb, LW), 0.0, 1.0) : _c0.a;
      float aB = key > 0.5 ? clamp(dot(_c1.rgb, LW), 0.0, 1.0) : _c1.a;
      // (F_A, F_B) for: 0 clear · 1 A · 2 B · 3 A over B · 4 B over A · 5 A in B · 6 B in A
      //                 7 A out B · 8 B out A · 9 A atop B · 10 B atop A · 11 xor
      vec2 F = mode < 0.5 ? vec2(0.0)       : mode < 1.5 ? vec2(1.0, 0.0)
             : mode < 2.5 ? vec2(0.0, 1.0)  : mode < 3.5 ? vec2(1.0, 1.0 - aA)
             : mode < 4.5 ? vec2(1.0 - aB, 1.0) : mode < 5.5 ? vec2(aB, 0.0)
             : mode < 6.5 ? vec2(0.0, aA)   : mode < 7.5 ? vec2(1.0 - aB, 0.0)
             : mode < 8.5 ? vec2(0.0, 1.0 - aA) : mode < 9.5 ? vec2(aB, 1.0 - aA)
             : mode < 10.5 ? vec2(1.0 - aB, aA) : vec2(1.0 - aB, 1.0 - aA);
      vec2 k = vec2(aA, aB) * F;
      return vec4(_c0.rgb * k.x + _c1.rgb * k.y, k.x + k.y);`,
  })

  // ─── bits / alu (3-bit digitizer, bit reorder, ALU) ───────────────────────
  // WebGL1 has no integer bit ops: bits are unpacked with floor/mod.
  setFunction({
    name: 'bits',
    type: 'color',
    inputs: [
      { type: 'float', name: 'order', default: 0 },
      { type: 'float', name: 'op', default: 0 },
      { type: 'float', name: 'mask', default: 7 },
    ],
    glsl: `
      vec3 q = floor(clamp(_c0.rgb, 0.0, 0.99999) * 8.0);
      vec3 b2 = floor(q / 4.0), b1 = mod(floor(q / 2.0), 2.0), b0 = mod(q, 2.0);
      float s = mod(floor(order), 6.0);
      vec3 B2 = b2, B1 = b1, B0 = b0;                     // 0: b2 b1 b0
      if (s > 0.5 && s < 1.5)      { B1 = b0; B0 = b1; }   // 1: b2 b0 b1
      else if (s < 2.5 && s > 1.5) { B2 = b1; B1 = b2; }   // 2: b1 b2 b0
      else if (s < 3.5 && s > 2.5) { B2 = b1; B1 = b0; B0 = b2; } // 3: b1 b0 b2
      else if (s < 4.5 && s > 3.5) { B2 = b0; B1 = b2; B0 = b1; } // 4: b0 b2 b1
      else if (s > 4.5)            { B2 = b0; B0 = b2; }   // 5: b0 b1 b2 (reversed)
      float m = mod(floor(mask), 8.0);
      float m2 = floor(m / 4.0), m1 = mod(floor(m / 2.0), 2.0), m0 = mod(m, 2.0);
      if (op > 0.5 && op < 1.5)      { B2 *= m2; B1 *= m1; B0 *= m0; }                              // AND
      else if (op > 1.5 && op < 2.5) { B2 = max(B2, m2); B1 = max(B1, m1); B0 = max(B0, m0); }      // OR
      else if (op > 2.5)             { B2 = abs(B2 - m2); B1 = abs(B1 - m1); B0 = abs(B0 - m0); }   // XOR
      return vec4((4.0 * B2 + 2.0 * B1 + B0) / 7.0, _c0.a);`,
  })

  setFunction({
    name: 'alu',
    type: 'combine',
    inputs: [{ type: 'float', name: 'op', default: 4 }],
    glsl: `
      vec3 a = floor(clamp(_c0.rgb, 0.0, 0.99999) * 8.0), b = floor(clamp(_c1.rgb, 0.0, 0.99999) * 8.0);
      vec3 o = vec3(0.0);
      if (op < 0.5) o = mod(a + b, 8.0);
      else if (op < 1.5) o = mod(a - b + 8.0, 8.0);
      else {
        for (int j = 0; j < 3; j++) {
          float p = j == 0 ? 1.0 : j == 1 ? 2.0 : 4.0;
          vec3 x = mod(floor(a / p), 2.0), y = mod(floor(b / p), 2.0);
          vec3 r = op < 2.5 ? x * y : op < 3.5 ? max(x, y) : op < 4.5 ? abs(x - y)
                 : op < 5.5 ? 1.0 - x * y : op < 6.5 ? 1.0 - max(x, y) : 1.0 - abs(x - y);
          o += r * p;
        }
      }
      return vec4(o / 7.0, max(_c0.a, _c1.a));`,
  })

  // ─── wrapShift / wrapShiftBy (comparator + ramp shifter) ──────────────────
  const WRAP_BODY = `
      vec3 x = _c0.rgb;
      vec3 k = step(vec3(s), x);
      if (logic < 0.5) return vec4(fract(x - s), _c0.a);
      if (logic > 1.5) return vec4(k, _c0.a);
      return vec4(k.r * k.g * k.b, max(k.r, max(k.g, k.b)), mod(k.r + k.g + k.b, 2.0), _c0.a);`

  setFunction({
    name: 'wrapShift',
    type: 'color',
    inputs: [
      { type: 'float', name: 'shift', default: 0.5 },
      { type: 'float', name: 'logic', default: 0 },
    ],
    glsl: `
      float s = shift;` + WRAP_BODY,
  })

  setFunction({
    name: 'wrapShiftBy',
    type: 'combine',
    inputs: [
      { type: 'float', name: 'shift', default: 0.5 },
      { type: 'float', name: 'depth', default: 0.5 },
      { type: 'float', name: 'logic', default: 0 },
    ],
    glsl: `
      float s = shift + depth * (dot(_c1.rgb, vec3(0.299, 0.587, 0.114)) - 0.5);` + WRAP_BODY,
  })

  // ─── lineScramble / lineScrambleColor (pay-TV line scrambling) ────────────
  // Both hash the same scan-line index, so the coord and colour halves always agree.
  const LINE_HASH = (y) => `
      float N = lines > 0.5 ? floor(lines) : resolution.y;
      float L = floor(clamp(${y}, 0.0, 0.99999) * N);
      float h = mode > 0.5 && mode < 1.5 ? L / N
              : fract(sin((L + 1.0) * 12.9898 + floor(seed) * 78.233) * 43758.5453);`

  setFunction({
    name: 'lineScramble',
    type: 'coord',
    inputs: [
      { type: 'float', name: 'mode', default: 0 },
      { type: 'float', name: 'depth', default: 0.5 },
      { type: 'float', name: 'decode', default: 0 },
      { type: 'float', name: 'seed', default: 0 },
      { type: 'float', name: 'lines', default: 240 },
    ],
    glsl: LINE_HASH('_st.y') + `
      if (mode > 1.5) return vec2(_st.x - (floor(3.0 * h) * depth - decode), _st.y);
      return vec2(fract(_st.x + depth * h - decode), _st.y);`,
  })

  setFunction({
    name: 'lineScrambleColor',
    type: 'color',
    inputs: [
      { type: 'float', name: 'mode', default: 2 },
      { type: 'float', name: 'hue', default: 0.23 },
      { type: 'float', name: 'invert', default: 0 },
      { type: 'float', name: 'seed', default: 0 },
      { type: 'float', name: 'lines', default: 240 },
    ],
    glsl: LINE_HASH('gl_FragCoord.y / resolution.y') + TO_IQ + `
      float a = 6.2831853 * hue * (mode > 1.5 ? floor(3.0 * h) : h), ca = cos(a), sa = sin(a);
      iq = vec2(ca * iq.x - sa * iq.y, sa * iq.x + ca * iq.y);
      vec3 o = ${FROM_IQ('Y', 'iq.x', 'iq.y')};
      if (invert > 0.5 && mod(floor(L / exp2(floor(invert) - 1.0)), 2.0) > 0.5) o = 1.0 - o;
      return vec4(o, _c0.a);`,
  })

  // ─── waveshape (sine / exp / log / trapezoid shapers) ────────────────────
  setFunction({
    name: 'waveshape',
    type: 'color',
    inputs: [
      { type: 'float', name: 'mode', default: 0 },
      { type: 'float', name: 'gain', default: 4 },
    ],
    glsl: `
      vec3 t = clamp(_c0.rgb, 0.0, 1.0);
      vec3 s = 0.5 - 0.5 * cos(3.14159265 * t);
      vec3 p = clamp(gain * (t - 0.5) + 0.5, 0.0, 1.0);
      vec3 o = mode < 0.5 ? s : mode < 1.5 ? 2.0 * t - s
             : mode < 2.5 ? t * t : mode < 3.5 ? 2.0 * t - t * t
             : mode < 4.5 ? p : mode < 5.5 ? 2.0 * t - p
             : mode < 6.5 ? 2.0 * t - 2.0 * p + 0.5
             : pow(t, vec3(max(gain, 0.01)));
      return vec4(clamp(o, 0.0, 1.0), _c0.a);`,
  })

  // ─── howlround (line-to-line feedback) ───────────────────────────────────
  setFunction({
    name: 'howlround',
    type: 'src',
    inputs: [
      { type: 'sampler2D', name: 'tex', default: out0 },
      { type: 'float', name: 'zoom', default: 1.05 },
      { type: 'float', name: 'decay', default: 0.9 },
      { type: 'float', name: 'inject', default: 0.2 },
      { type: 'float', name: 'drift', default: 0.01 },
      { type: 'float', name: 'shift', default: 0 },
      { type: 'float', name: 'taps', default: 32 },
      { type: 'float', name: 'lines', default: 240 },
    ],
    glsl: `
      const vec3 LW = vec3(0.299, 0.587, 0.114);
      float N = lines > 0.5 ? floor(lines) : resolution.y;
      float K = clamp(floor(taps), 1.0, 64.0);
      float x = _st.x, w = inject;
      vec3 acc = vec3(0.0);
      for (int k = 0; k < 64; k++) {
        if (float(k) >= K) break;
        float y = _st.y - float(k) / N;           // older lines are above (y = 0 at the top)
        if (y < 0.0) break;                        // above the frame: blanking
        vec3 c = texture2D(tex, vec2(fract(x), y)).rgb;
        float Y = dot(c, LW);
        vec2 iq = vec2(dot(c, vec3(0.596, -0.274, -0.322)), dot(c, vec3(0.211, -0.523, 0.312)));
        float A = 6.2831853 * drift * float(k), ca = cos(A), sa = sin(A);
        acc += w * vec3(Y, ca * iq.x - sa * iq.y, sa * iq.x + ca * iq.y);
        w *= decay;
        x = 0.5 + (x - 0.5) / max(zoom, 1e-3) - shift;   // the next older line, read magnified
      }
      return vec4(clamp(${FROM_IQ('acc.x', 'acc.y', 'acc.z')}, 0.0, 1.0), 1.0);`,
  })

  // ─── scanEnhance (overdriven video enhancer along the scan line) ─────────
  setFunction({
    name: 'scanEnhance',
    type: 'src',
    inputs: [
      { type: 'sampler2D', name: 'tex', default: out0 },
      { type: 'float', name: 'enhance', default: 0.3 },
      { type: 'float', name: 'ring', default: 1.5 },
      { type: 'float', name: 'bias', default: 0 },
      { type: 'float', name: 'smear', default: 0 },
      { type: 'float', name: 'blowout', default: 0 },
      { type: 'float', name: 'width', default: 0.01 },
      { type: 'float', name: 'taps', default: 12 },
    ],
    glsl: `
      const vec3 LW = vec3(0.299, 0.587, 0.114);
      float K = clamp(floor(taps), 1.0, 32.0);
      float wd = max(width, 1e-4);
      float d = max(3.0 * wd / K, 1.0 / resolution.x);
      vec4 x0 = texture2D(tex, _st);
      vec3 acc = x0.rgb;
      float ws = 1.0, hot = 0.0, th = 1.0 - blowout;
      for (int k = 1; k <= 32; k++) {
        if (float(k) > K) break;
        vec2 p = _st - vec2(d * float(k), 0.0);
        vec3 sm = p.x < 0.0 ? vec3(0.0) : texture2D(tex, p).rgb;   // blanking is black
        float w = exp(-float(k) * d / wd);
        acc += w * sm; ws += w;
        if (blowout > 0.0) hot = max(hot, (dot(sm, LW) - th) * exp(-float(k) / K));  // overload trails right
      }
      vec3 lp = acc / ws;
      vec3 y = mix(x0.rgb + ring * (x0.rgb - lp), lp, clamp(smear, 0.0, 1.0));   // peaking, or smear
      y = 0.5 + exp2(6.0 * enhance) * (y - 0.5 + bias);                         // drive: up to ×64
      vec3 e2 = exp(clamp(4.0 * y - 2.0, -12.0, 12.0));                          // tanh soft clip, faded in with drive,
      vec3 soft = 0.5 + 0.5 * ((e2 - 1.0) / (e2 + 1.0)) / 0.7615942;             // tanh(2y − 1)/tanh(1): 0 → 0, 1 → 1
      y = mix(clamp(y, 0.0, 1.0), soft, clamp(4.0 * enhance, 0.0, 1.0));
      return vec4(clamp(y + 4.0 * max(hot, 0.0), 0.0, 1.0), x0.a);`,
  })

  // ─── procBy (proc amp with per-pixel control voltages) ────────────────────
  setFunction({
    name: 'procBy',
    type: 'combine',
    inputs: [
      { type: 'float', name: 'contrast', default: 1 },
      { type: 'float', name: 'bright', default: 0 },
      { type: 'float', name: 'hue', default: 0 },
      { type: 'float', name: 'sat', default: 0 },
    ],
    glsl: TO_IQ + `
      float m = dot(_c1.rgb, vec3(0.299, 0.587, 0.114)) - 0.5;
      Y = 0.5 + (1.0 + 2.0 * contrast * m) * (Y - 0.5) + bright * m;
      float a = 6.2831853 * hue * m, ca = cos(a), sa = sin(a);
      iq = (1.0 + 2.0 * sat * m) * vec2(ca * iq.x - sa * iq.y, sa * iq.x + ca * iq.y);
      return vec4(${FROM_IQ('Y', 'iq.x', 'iq.y')}, _c0.a);`,
  })

  // ─── meshWarp (vertex-mesh displacement) ─────────────────────────────────
  setFunction({
    name: 'meshWarp',
    type: 'src',
    inputs: [
      { type: 'sampler2D', name: 'tex', default: out0 },
      { type: 'sampler2D', name: 'disp', default: out1 },
      { type: 'float', name: 'amount', default: 0.2 },
      { type: 'float', name: 'res', default: 8 },
    ],
    glsl: `
      float R = max(floor(res), 1.0);
      vec2 p = _st * R, i = floor(p), f = p - i;
      vec2 hi = 1.0 - 0.5 / resolution;          // vertex R sits on the right/bottom edge
      vec2 d00 = texture2D(disp, min(i / R, hi)).rg;
      vec2 d10 = texture2D(disp, min((i + vec2(1.0, 0.0)) / R, hi)).rg;
      vec2 d01 = texture2D(disp, min((i + vec2(0.0, 1.0)) / R, hi)).rg;
      vec2 d11 = texture2D(disp, min((i + 1.0) / R, hi)).rg;
      vec2 dv = mix(mix(d00, d10, f.x), mix(d01, d11, f.x), f.y) - 0.5;
      return texture2D(tex, fract(_st + amount * dv));   // wraps like src()`,
  })

  // ═══ v0.5.0 ═══════════════════════════════════════════════════════════════

  // ─── lumaHueBy (luma-to-hue colorizer, hue angle per pixel) ──────────────
  setFunction({
    name: 'lumaHueBy',
    type: 'combine',
    inputs: [
      { type: 'float', name: 'depth', default: 1 },
      { type: 'float', name: 'spread', default: 1 },
      { type: 'float', name: 'sat', default: 1 },
    ],
    glsl: TO_IQ + `
      float m = dot(_c1.rgb, vec3(0.299, 0.587, 0.114)) - 0.5;
      float a = 6.2831853 * (depth * m + spread * (Y - 0.5)), ca = cos(a), sa = sin(a);
      iq = sat * vec2(ca * iq.x - sa * iq.y, sa * iq.x + ca * iq.y);
      return vec4(${FROM_IQ('Y', 'iq.x', 'iq.y')}, _c0.a);`,
  })

  // ─── chromaKeyBy (chroma key, key colour per pixel) ──────────────────────
  // Same window maths as chromaKey; the centre is cv.rg read as toYIQ's (I + ½, Q + ½)
  setFunction({
    name: 'chromaKeyBy',
    type: 'combine',
    inputs: [
      { type: 'float', name: 'depth', default: 1 },
      { type: 'float', name: 'size', default: 0.2 },
      { type: 'float', name: 'fringe', default: 0.1 },
    ],
    glsl: TO_IQ + `
      vec2 d = abs(iq - depth * (_c1.rg - 0.5));
      float k = clamp((size - max(d.x, d.y)) / max(fringe, 1e-3) + 0.5, 0.0, 1.0);
      return vec4(c, _c0.a * (1.0 - k));`,
  })

  // ─── dither (ordered Bayer dither) ───────────────────────────────────────
  // Bayer index built bit by bit (WebGL1 has no integer ops): for each bit i of the cell's
  // x and y, add (2·(x_i XOR y_i) + y_i)·4^(n−1−i). n = 1, 2, 3 gives the 2×2, 4×4, 8×8 matrix.
  setFunction({
    name: 'dither',
    type: 'color',
    inputs: [
      { type: 'float', name: 'levels', default: 2 },
      { type: 'float', name: 'size', default: 2 },
      { type: 'float', name: 'mode', default: 0 },
    ],
    glsl: `
      vec2 cell = floor(gl_FragCoord.xy / max(floor(size), 1.0));
      float n = mode < 0.5 ? 2.0 : mode < 1.5 ? 3.0 : 1.0;
      float B = 0.0;
      for (int i = 0; i < 3; i++) {
        if (float(i) >= n) break;
        vec2 b = mod(floor(cell / exp2(float(i))), 2.0);
        B += (2.0 * abs(b.x - b.y) + b.y) * exp2(2.0 * (n - 1.0 - float(i)));
      }
      float t = (B + 0.5) / exp2(2.0 * n);
      float L = max(floor(levels), 2.0) - 1.0;
      return vec4(floor(clamp(_c0.rgb, 0.0, 1.0) * L + t) / L, _c0.a);`,
  })

  // ─── phaser (per-channel horizontal delay in YIQ) ─────────────────────────
  // 4 reads: the pixel itself (its Y, I + ½, Q + ½ set each channel's delay), then one per channel.
  // A delay line maps forward (a sample written at x appears at x + d); the gather here uses the
  // delay computed at the output pixel, which is the same wherever the value changes slowly.
  setFunction({
    name: 'phaser',
    type: 'src',
    inputs: [
      { type: 'sampler2D', name: 'tex', default: out0 },
      { type: 'float', name: 'yPhase', default: 0 },
      { type: 'float', name: 'iPhase', default: 0.02 },
      { type: 'float', name: 'qPhase', default: 0.02 },
      { type: 'float', name: 'yDisp', default: 0 },
      { type: 'float', name: 'iDisp', default: 0 },
      { type: 'float', name: 'qDisp', default: 0 },
      { type: 'float', name: 'flip', default: 0 },
    ],
    glsl: `
      const vec3 LW = vec3(0.299, 0.587, 0.114), IW = vec3(0.596, -0.274, -0.322), QW = vec3(0.211, -0.523, 0.312);
      vec4 x0 = texture2D(tex, _st);
      vec3 v = vec3(dot(x0.rgb, LW), dot(x0.rgb, IW) + 0.5, dot(x0.rgb, QW) + 0.5);
      vec3 d = vec3(yPhase, iPhase, qPhase) + vec3(yDisp, iDisp, qDisp) * v;
      float f = mod(floor(flip + 0.5), 8.0);
      vec3 inv = vec3(floor(f / 4.0), mod(floor(f / 2.0), 2.0), mod(f, 2.0));   // 1 = inverted
      float Y = dot(texture2D(tex, vec2(fract(_st.x - d.x), _st.y)).rgb, LW);   // wraps like src()
      float I = dot(texture2D(tex, vec2(fract(_st.x - d.y), _st.y)).rgb, IW);
      float Q = dot(texture2D(tex, vec2(fract(_st.x - d.z), _st.y)).rgb, QW);
      Y = inv.x > 0.5 ? 1.0 - Y : Y;
      I = inv.y > 0.5 ? -I : I;
      Q = inv.z > 0.5 ? -Q : Q;
      return vec4(${FROM_IQ('Y', 'I', 'Q')}, x0.a);`,
  })

  // ─── foldChain (doubler cascade with routed phase) ────────────────────────
  // route's base-3 digits, least significant first = stage 1: 0 off · 1 +phase · 2 −phase.
  // The +0.5 offsets keep floor/mod exact on integers whatever the GPU's division rounding.
  setFunction({
    name: 'foldChain',
    type: 'color',
    inputs: [
      { type: 'float', name: 'freq', default: 1 },
      { type: 'float', name: 'phase', default: 0 },
      { type: 'float', name: 'route', default: 1 },
      { type: 'float', name: 'stages', default: 5 },
    ],
    glsl: `
      vec3 x = _c0.rgb * freq;
      float n = clamp(floor(stages), 1.0, 6.0), r = floor(max(route, 0.0)), p = 1.0;
      for (int i = 0; i < 6; i++) {
        if (float(i) >= n) break;
        float dg = floor(mod(floor((r + 0.5) / p) + 0.5, 3.0));
        x += dg < 0.5 ? 0.0 : dg < 1.5 ? phase : -phase;
        x = 1.0 - abs(1.0 - 2.0 * fract(x));
        p *= 3.0;
      }
      return vec4(x, _c0.a);`,
  })

  // ─── foldMix (rectifier → mixer cascade with a second chain) ──────────────
  // R(x) = |1 − 2·fract(x − c + ½)|: 0 at the centre c, 1 at c ± ½, periodic, so add/sub sums
  // fold back into 0–1 instead of clipping. stages rectifiers, B mixed in between them.
  setFunction({
    name: 'foldMix',
    type: 'combine',
    inputs: [
      { type: 'float', name: 'stages', default: 4 },
      { type: 'float', name: 'mode', default: 0 },
      { type: 'float', name: 'centre', default: 0.5 },
    ],
    glsl: `
      vec3 b = _c1.rgb;
      vec3 x = abs(1.0 - 2.0 * fract(_c0.rgb - centre + 0.5));
      float n = clamp(floor(stages), 1.0, 6.0);
      for (int i = 1; i < 6; i++) {
        if (float(i) >= n) break;
        x = mode < 0.5 ? 0.5 * (x + b) : mode < 1.5 ? x + b : x - b;
        x = abs(1.0 - 2.0 * fract(x - centre + 0.5));
      }
      return vec4(x, _c0.a);`,
  })

  // ─── accum (integrator for modulated speeds) ─────────────────────────────
  // step(dt) runs once per new frame time, however many arguments call the returned function
  const perFrame = (step) => {
    let last = null, out = 0
    return () => {
      const t = typeof G.time === 'number' ? G.time : performance.now() / 1000
      if (t !== last) { out = step(last === null ? 0 : Math.min(0.25, Math.max(0, t - last))); last = t }
      return out
    }
  }
  const accum = (rate = 0.1, wrap = 1) => {
    let v = 0
    return perFrame((dt) => {
      v += Number(val(rate)) * dt
      const w = Number(val(wrap))
      if (w > 0) v = ((v % w) + w) % w
      return v
    })
  }

  // ─── scrolls (scroll-generator motion paths) ─────────────────────────────
  const tri = (u) => 1 - Math.abs(1 - 2 * fract(u)) // 0 → 1 → 0, period 1
  const ease = (u) => u * u * (3 - 2 * u)
  // Smooth-cornered square loop, phase u in [0,1): each quarter eases one coordinate across
  const squarePath = (u) => {
    const k = Math.floor(fract(u) * 4), e = ease(fract(u) * 4 - k)
    return [[e, 0], [1, e], [1 - e, 1], [0, 1 - e]][k]
  }
  // Seeded value noise (one random value per integer, per channel)
  const hash = (n, seed) => fract(Math.sin(n * 127.1 + seed * 311.7) * 43758.5453)
  const vnoise = (u, seed, held) => {
    const i = Math.floor(u), f = u - i
    return held ? hash(i, seed) : hash(i, seed) + (hash(i + 1, seed) - hash(i, seed)) * ease(f)
  }

  const PATHS = {
    H: (u) => [2 * fract(u) - 1, 0],
    V: (u) => [0, 2 * fract(u) - 1],
    HV: (u) => [2 * fract(u) - 1, 2 * fract(u) - 1],
    O: (u) => [Math.cos(2 * Math.PI * u) * (G.height / G.width), Math.sin(2 * Math.PI * u)],
    PP: (u) => [2 * tri(u) - 1, Math.sin(2 * Math.PI * u * 0.618)],
    C: (u) => squarePath(u).map((v) => 2 * v - 1),
    J: (u) => {
      const r = 0.6 + 0.4 * Math.cos(2 * Math.PI * u * 5)
      return [r * Math.cos(2 * Math.PI * u) * (G.height / G.width), r * Math.sin(2 * Math.PI * u)]
    },
    R: (u) => [2 * vnoise(u, 1, false) - 1, 2 * vnoise(u, 2, false) - 1],
    RH: (u) => [2 * vnoise(u, 1, true) - 1, 2 * vnoise(u, 2, true) - 1],
  }

  const scrolls = (mode = 'O', speed = 0.1, depth = 0.5) => {
    const path = PATHS[String(mode).toUpperCase()]
    if (!path) fail(`scrolls: unknown mode '${mode}' (one of ${Object.keys(PATHS).join(' ')})`)
    // Hydra may pass ({ time }) to argument functions; fall back to the global clock.
    const at = (props, k) => {
      const t = props && typeof props.time === 'number' ? props.time : G.time
      return val(depth) * path(val(speed) * t)[k]
    }
    return { x: (props) => at(props, 0), y: (props) => at(props, 1) }
  }

  G.hydraEuro = { version: VERSION, iqOf, scrolls, accum }
  console.log(`${NAME} ${VERSION} loaded: .fold .foldBy scanOsc resetOsc scanFilter .key .keyBy .hv .logic .remap .polar .ribbons .toYIQ .fromYIQ .iq .chromaKey ramps .lumaHue .compose .bits .alu .wrapShift .wrapShiftBy .lineScramble .lineScrambleColor .waveshape howlround scanEnhance .procBy meshWarp .lumaHueBy .chromaKeyBy .dither phaser .foldChain .foldMix · hydraEuro.scrolls .accum`)
})()
