// Screen-space pen paths, in a 1080 × 310 writing area. Each piece owns a
// contiguous interval of the trefoil. Dots are short lengths of the same wire.
// First point, then a list of line, quadratic or cubic Bézier segments.
const script = [
  // E and r share the upstroke at the baseline.
  [
    [195, 95],
    [239, 7, 79, 33, 79, 102],
    [79, 153, 160, 169, 162, 136],
    [164, 103, 35, 146, 35, 212],
    [35, 282, 185, 245, 228, 149],
    [239, 122, 253, 115, 251, 135],
    [248, 152, 224, 167, 246, 160],
    [286, 144],
    [305, 136, 295, 155],
    [279, 187, 249, 249, 280, 239],
    [308, 229, 329, 195],
  ],
  [
    [377, 96],
    [378, 95],
  ],
  [
    [361, 142],
    [354, 170, 293, 276, 370, 230],
    [386, 217, 400, 203],
  ],
  [
    [487, 168],
    [510, 117, 440, 127, 406, 192],
    [369, 266, 458, 251, 505, 195],
  ],

  // The L turns under the baseline and sweeps toward the u.
  [
    [553, 166],
    [636, 182, 775, 21, 706, 27],
    [649, 32, 632, 192, 561, 234],
    [515, 261, 512, 207, 543, 207],
    [609, 206, 657, 317, 750, 251],
  ],
  [
    [791, 140],
    [765, 184, 731, 261, 786, 231],
    [818, 207, 848, 152],
    [869, 121, 851, 163],
    [834, 201, 798, 265, 867, 231],
    [896, 213, 915, 177],
  ],
  [
    [964, 138],
    [914, 126, 855, 249, 919, 241],
    [976, 234, 1009, 123, 961, 139],
    [926, 152, 956, 209, 1015, 160],
  ],
  [
    [1025, 236],
    [1026, 235],
  ],
]

const mix = (a: number, b: number, t: number) => a + (b - a) * t

export const smooth = (a: number, b: number, value: number) => {
  const x = Math.max(0, Math.min(1, (value - a) / (b - a)))
  return x * x * (3 - 2 * x)
}

// Join a constant-speed middle to short, tangent-matched ramps at either end.
export function glide(start: number, end: number, progress: number, ramp = 0.18) {
  const t = Math.max(0, Math.min(1, (progress - start) / (end - start)))
  const speed = 1 / (1 - ramp)
  if (t < ramp) return (speed * t * t) / (2 * ramp)
  if (t > 1 - ramp) return 1 - (speed * (1 - t) ** 2) / (2 * ramp)
  return speed * (t - ramp / 2)
}

// Flatten each curve just once. Walking the cumulative lengths in order
// avoids repeated browser path measurements during startup.
function penStroke([start, ...segments]: number[][]) {
  const points = [{ x: start[0], y: start[1], length: 0 }]
  for (const segment of segments) {
    const [a, b, c, d, e, f] = segment
    const origin = points[points.length - 1]
    const steps = segment.length === 2 ? 1 : 48
    for (let k = 1; k <= steps; k++) {
      const t = k / steps,
        u = 1 - t
      let x: number, y: number
      if (segment.length === 6) {
        x = u ** 3 * origin.x + 3 * u * u * t * a + 3 * u * t * t * c + t ** 3 * e
        y = u ** 3 * origin.y + 3 * u * u * t * b + 3 * u * t * t * d + t ** 3 * f
      } else if (segment.length === 4) {
        x = u * u * origin.x + 2 * u * t * a + t * t * c
        y = u * u * origin.y + 2 * u * t * b + t * t * d
      } else {
        x = a
        y = b
      }
      const prev = points[points.length - 1]
      points.push({ x, y, length: prev.length + Math.hypot(x - prev.x, y - prev.y) })
    }
  }
  let i = 1
  return {
    length: points[points.length - 1].length,
    at(distance: number) {
      while (i > 1 && points[i - 1].length > distance) i--
      while (i < points.length - 1 && points[i].length < distance) i++
      const a = points[i - 1],
        b = points[i]
      const f = (distance - a.length) / (b.length - a.length)
      return { x: mix(a.x, b.x, f), y: mix(a.y, b.y, f) }
    },
  }
}

type Vec = [number, number, number]
const pi = Math.PI
const caps = 6

// Sample the pen by distance. Smooth the pen path over a few neighboring
// samples. Depth increases through each crossing, including
// the narrow hairpins in r and u. Values are in pen units, not screen pixels.
function makeStrokes(compact: boolean) {
  const paths = script.map(penStroke)
  const lengths = paths.map((path) => Math.max(path.length, 42))
  return paths.map(({ at, length }, index) => {
    const word = index < 4 ? 0 : 1
    const part = index % 4
    const total = lengths.slice(word * 4, word * 4 + 4).reduce((a, b) => a + b)
    const start = lengths.slice(word * 4, index).reduce((a, b) => a + b, 0)
    const n = Math.ceil(lengths[index] / (compact ? 5 : 3.8))
    const step = lengths[index] / n
    const flat = Array.from({ length: n + 1 }, (_, i) => at((length * i) / n))
    const sample = (i: number, sigma: number) => {
      const reach = Math.min(n, Math.ceil((3 * sigma) / step))
      let x = 0,
        y = 0,
        sum = 0
      for (let k = -reach; k <= reach; k++) {
        const weight = Math.exp(-0.5 * ((k * step) / sigma) ** 2)
        const j = i + k,
          q = flat[j < 0 ? -j : j > n ? 2 * n - j : j],
          end = j < 0 ? flat[0] : flat[n]
        x += (j < 0 || j > n ? 2 * end.x - q.x : q.x) * weight
        y += (j < 0 || j > n ? 2 * end.y - q.y : q.y) * weight
        sum += weight
      }
      return [x / sum + (word ? 36 : -16) - 544, 152 - y / sum]
    }
    // Arc center, blending distance and height of each overpass.
    const lifts: number[][][] = [
      [
        [312, 90, 38],
        [600, 138, -157],
        [777, 41, 67],
        [818, 32, 49],
        [887, 29, 33],
        [949, 33, -33],
        [985, 40, 42],
        [1067, 62, -191],
      ],
      [],
      [[103, 42, 44]],
      [],
      [
        [230, 66, 40],
        [556, 68, 36],
        [736, 92, -50],
      ],
      [
        [103, 44, 32],
        [164, 39, -42],
        [251, 53, 122],
        [353, 58, -97],
        [440, 50, -28],
      ],
      [
        [155, 97, -19],
        [289, 57, 55],
      ],
      [],
    ]
    // Two different loose flourishes lead the tips towards the E and L.
    const guide = penStroke(
      word === 0
        ? [
            [118, 87],
            [117, 208, -211, 185, -206, 60],
            [-201, -63, 36, -12, -34, 45],
            [-103, 100, -272, -52, -184, -130],
            [-99, -197, 109, -146, 214, 57],
          ]
        : [
            [-191, 64],
            [-16, -20, 182, 158, 58, 183],
            [-67, 208, -209, -63, -169, -117],
            [-114, -188, 76, -156, 213, 41],
          ],
    )
    const points = flat.map((_, i) => {
      const s = i * step
      const [x, y] = sample(i, 6)
      let z = 0.008 * s
      for (const [center, reach, height] of lifts[index])
        z += height * smooth(center - reach, center + reach, s)
      z += [-23, 2, -21, 49, -39, -49, 16, 0][index]
      const u = (start + s) / total,
        guidePoint = guide.at(guide.length * u)
      return { x, y, z, u, gx: guidePoint.x, gy: guidePoint.y }
    })
    return { word, part, points, n, step, length, guide, dot: length < 3 }
  })
}

// Feed the tip along the real pen curves. Each initial keeps its two turns
// while more wire slides around them, then the following pen stroke grows
// from the contact point on the previous one.
type Stroke = ReturnType<typeof makeStrokes>[number]
function follow(stroke: Stroke, t: number, pos: Vec, join = 1) {
  const d = Math.min(1, Math.max(0, t)) * stroke.n
  const i = Math.min(stroke.n - 1, Math.floor(d))
  const a = stroke.points[i],
    b = stroke.points[i + 1]
  pos[0] = mix(pos[0], mix(a.x, b.x, d - i), join)
  pos[1] = mix(pos[1], mix(a.y, b.y, d - i), join)
  return mix(a.z, b.z, d - i)
}

function unit(x: number, y: number, z: number): Vec {
  const r = 1 / (Math.hypot(x, y, z) || 1)
  return [x * r, y * r, z * r]
}
function cross([x, y, z]: Vec, [a, b, c]: Vec): Vec {
  return [y * c - z * b, z * a - x * c, x * b - y * a]
}
function dot([x, y, z]: Vec, [a, b, c]: Vec) {
  return x * a + y * b + z * c
}

// Work in sculpture space. Viewport scale, pointer orbit, and the flight
// into the header are rigid transforms in the vertex shader.
export function createWire(compact: boolean) {
  const strokes = makeStrokes(compact)
  // E and r share a single pen path. The first 741 units end on the upstroke.
  const eEnd = 741 / strokes[0].length
  const eTip: Vec = [0, 0, 0]
  follow(strokes[0], eEnd, eTip)
  const count = strokes.reduce((sum, p) => sum + p.n + 1 + 2 * caps, 0)
  const rows = new Float32Array(count * 16)
  const centers = strokes.map(({ n }) => Array.from({ length: n + 1 }, (): Vec => [0, 0, 0]))
  const ends: Vec[] = []
  const tips = Array.from({ length: 2 * caps + 1 }, (_, j) => {
    const angle = ((j - caps) * pi) / (2 * caps)
    return [Math.cos(angle), Math.sin(angle)]
  })
  function update(p: number, stacked: boolean) {
    // The (2,3) torus is two laps of a braid. Cut both laps on the same
    // meridian. Shorten the angular interval before allowing the free ends
    // to turn. Opposite signs keep the passes on opposite sides of the core.
    const slack = smooth(0, 0.27, p)
    const seam = smooth(0.045, 0.245, p)
    const gap = 0.59 * seam
    const parting = smooth(0.323, 0.637, p)
    const split = smooth(0.437, 0.7, p)
    const pitch = smooth(0.445, 0.54, p)
    const broad = smooth(0.38, 0.57, p)
    // Pull the loops inward as they curl, continuing through the r and u.
    const form = glide(0.551, 0.753, p)
    const reach = glide(0.54, 0.812, p)
    // Start feeding the lowercase strokes before the curls come to rest.
    const er = mix(eEnd, 1, glide(0.564, 0.774, p))
    const stem = glide(0.746, 0.85, p)
    const cup = smooth(0.597, 0.803, p)
    // Let each loop open while the preceding upstroke is still in motion.
    // Blend the join on the main clock so the pen doesn't ease in twice.
    const writeC = glide(0.816, 0.995, p)
    const writeO = glide(0.764, 0.98, p)
    const joinC = smooth(0.816, 0.85, p)
    const joinO = smooth(0.764, 0.803, p)
    const weight = mix(mix(66, 39, slack), 14.6, smooth(0.24, 0.61, p))
    let row = 0
    for (let index = 0; index < strokes.length; index++) {
      const { word, part, points, n, step, guide, dot: bead } = strokes[index]
      const sign = word === 0 ? 1 : -1
      const curl = smooth(0.46 + word * 0.012, 0.625 + word * 0.012, p)
      const feed = smooth(0.564, word === 0 ? 0.75 : 0.648, p)
      // Keep the trailing strokes behind one another while they share a tip.
      // Return to the final crossing depths once the pen has cleared each join.
      const settle =
        index === 7 ? smooth(0.983, 1, p) : index === 6 ? smooth(0.958, 0.997, p) : smooth(0.88, 1, p)
      const lift = index === 1 ? smooth(0.831, 0.912, p) : index === 7 ? smooth(0.96, 1, p) : 0
      const radius = mix(weight, bead ? 14 : 9.65, form)
      const lineX = stacked ? (word ? -243 : 257) : 0
      const lineY = stacked ? sign * 149 : 0
      const positions = centers[index]
      for (let i = 0; i <= n; i++) {
        const { z, u, gx, gy } = points[i]
        const t = (u * (1 - 0.15 * split) + part * 0.05 * split) * 2 - 1
        const theta = t * (pi - gap)
        // A travelling release through the three crossings. The last pass
        // leaves the shared annulus only after the two laps have depth clearance.
        const unwind = smooth(0.205 + 0.04 * t, 0.435 + 0.04 * t, p)
        const phase = 1.5 * pi * t * (1 - unwind)
        const major = mix(178, 206, slack) - sign * mix(72, 77, slack) * Math.sin(phase)
        const height = sign * mix(106, 86, slack) * Math.cos(phase)
        const angle = theta + pi + parting * (word === 1 ? 1.65 : 0.45)
        const cx = parting * (stacked ? -sign * 28 : -sign * 276)
        const cy = parting * (stacked ? sign * 188 : sign * 18)
        const coilX = cx + mix(major * Math.cos(angle), gx, curl)
        const coilY = cy + mix(major * (1 - 0.24 * broad) * Math.sin(angle), gy, curl)
        // Put daylight between the free ends before curling them into
        // separate strokes. The i-dot and full stop use short spans of wire.
        const lane =
          height +
          pitch * ((u - 0.5) * 820 + (smooth(0.32, 0.66, u) - 0.5) * 72) +
          split * ((part - 1.5) * 72)
        if ((i === 0 || i === n) && p <= 0.46) {
          // Use the analytic tangent at the shared rings. One-sided finite
          // differences would leave hairline cracks before the cuts open.
          const l = Math.min(1, Math.max(0, (p - 0.205 - 0.04 * t) / 0.23))
          const dPhase = 1.5 * pi * (1 - unwind + (t * 6 * l * (1 - l) * 0.04) / 0.23)
          const dr = -sign * mix(72, 77, slack) * Math.cos(phase) * dPhase
          const rise = Math.min(1, Math.max(0, (u - 0.32) / 0.34))
          const dz = -sign * mix(106, 86, slack) * Math.sin(phase) * dPhase
          ends[i === 0 ? 0 : 1] = unit(
            dr * Math.cos(angle) - major * (pi - gap) * Math.sin(angle),
            (1 - 0.24 * broad) * (dr * Math.sin(angle) + major * (pi - gap) * Math.cos(angle)),
            dz + (pitch * (820 + (72 * 6 * rise * (1 - rise)) / 0.34)) / (2 * (1 - 0.15 * split)),
          )
        }
        const pos = positions[i]
        let over = 0
        pos[0] = coilX
        pos[1] = coilY
        if (reach > 0) {
          const f = i / n
          // Slide along the loose guide as it contracts to the capital.
          // The rest of the word rides the tip until its turn to unspool.
          const travel = mix(u, part === 0 ? f : 1, feed)
          const guideT = word === 0 ? (travel * er) / eEnd : travel
          const sweep = guide.at(guide.length * Math.min(1, guideT))
          if (word === 0) {
            over = follow(strokes[0], travel * er, pos)
            // Extend the guide past the E with the r at the larger loop's scale.
            if (guideT > 1) {
              sweep.x += 1.8 * (pos[0] - eTip[0])
              sweep.y += 1.8 * (pos[1] - eTip[1])
            }
            if (index > 0 && stem > 0) {
              const base = 65 / strokes[2].length
              follow(
                strokes[2],
                mix(base, index === 1 ? 0 : index === 2 ? f : 1, stem),
                pos,
                smooth(0, 0.25, stem),
              )
              if (index === 3 && writeC > 0)
                follow(strokes[3], mix(0.491, f, writeC), pos, joinC)
            }
          } else {
            over = follow(strokes[4], travel, pos)
            if (index > 4 && cup > 0) {
              const x = pos[0], y = pos[1]
              const depth = follow(
                strokes[5],
                mix(0.226, index === 5 ? f : 1, cup),
                pos,
                smooth(0, 0.27, cup),
              )
              // Carry the u with the moving end of the L until the guide settles.
              sweep.x += pos[0] - x
              sweep.y += pos[1] - y
              over = mix(over, depth, smooth(0, 0.3, cup))
              if (index > 5 && writeO > 0)
                follow(strokes[6], mix(0.165, index === 6 ? f : 1, writeO), pos, joinO)
            }
          }
          if (lift > 0) {
            pos[0] = mix(pos[0], points[i].x, lift)
            pos[1] = mix(pos[1], points[i].y, lift)
          }
          // Advance along the guide relative to the still-moving coil. Switching
          // straight to the guide would snap the L ahead before its curl finishes.
          pos[0] = mix(coilX + (sweep.x - gx) * curl, pos[0] + lineX, reach)
          pos[1] = mix(coilY + (sweep.y - gy) * curl, pos[1] + lineY, reach)
        }
        pos[2] = mix(lane + over * reach, z, settle)
      }
      // Rotation-minimising parallel transport through inflections. Every
      // segment uses the same rings in both directions of the animation.
      let side: Vec = [0, 0, 0],
        previous: Vec = [0, 0, 0]
      for (let i = 0; i <= n; i++) {
        const a = positions[Math.max(0, i - 1)],
          b = positions[Math.min(n, i + 1)]
        const tangent =
          p <= 0.46 && (i === 0 || i === n)
            ? ends[i === 0 ? 0 : 1]
            : unit(b[0] - a[0], b[1] - a[1], b[2] - a[2])
        if (i === 0 || p <= 0.46) {
          side = unit(...cross(tangent, Math.abs(tangent[2]) > 0.99 ? [1, 0, 0] : [0, 0, 1]))
        } else {
          const f = dot(side, tangent) / Math.max(0.00001, 1 + dot(previous, tangent))
          side = unit(
            side[0] - f * (previous[0] + tangent[0]),
            side[1] - f * (previous[1] + tangent[1]),
            side[2] - f * (previous[2] + tangent[2]),
          )
        }
        previous = tangent
        const up = cross(side, tangent)
        const [x, y, z] = positions[i]
        const pressure = 1 - 0.18 * smooth(-0.85, 0.8, tangent[1])
        const taper = bead
          ? 1
          : mix(1, pressure * (1 - 0.21 * (1 - smooth(0, 28 / step, Math.min(i, n - i)))), form)
        const thickness = radius * taper
        const rounded = (i === 0 ? part === 0 : part === 3)
          ? Math.min(1, (0.36 * gap * 100) / thickness)
          : Math.min(1, (split * 15) / thickness)
        for (let j = i === 0 ? -caps : 0; j <= (i === n ? caps : 0); j++) {
          const [cos, h] = tips[j + caps]
          const d = thickness * h * rounded
          const k = row++ * 16
          rows[k] = x + d * tangent[0]
          rows[k + 1] = y + d * tangent[1]
          rows[k + 2] = z + d * tangent[2]
          rows[k + 3] = Math.abs(j) === caps ? 0 : thickness * cos
          rows.set(side, k + 4)
          rows[k + 7] = cos
          rows.set(up, k + 8)
          rows[k + 11] = rounded === 0 && j !== 0 ? 2 : h
          rows.set(tangent, k + 12)
          rows[k + 15] = pi * points[i].u
        }
      }
    }
  }
  return { count, rows, update }
}
