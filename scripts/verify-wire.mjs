// Run with node --experimental-strip-types scripts/verify-wire.mjs
import { createWire } from '../src/components/signature.ts'

// Each pair of rings encloses a convex frustum. Test separating planes on
// their full circular discs, which conservatively bound all GPU triangles.
const samples = Number(process.argv[2] || 240)
if (!Number.isInteger(samples) || samples < 1) throw Error('Expected a positive sample count')
for (const compact of [false, true]) {
  const { rows: r, count, update } = createWire(compact)
  const bounds = new Float64Array(count * 6)
  const active = []
  const dot = (k, x, y, z) => r[k] * x + r[k + 1] * y + r[k + 2] * z
  function support(k, x, y, z) {
    const d = dot(k + 12, x, y, z) / Math.hypot(r[k + 12], r[k + 13], r[k + 14])
    return dot(k, x, y, z) + r[k + 3] * Math.sqrt(Math.max(0, 1 - d * d))
  }
  function divides(a, b, x, y, z) {
    const d = 1 / (Math.hypot(x, y, z) || 1)
    x *= d
    y *= d
    z *= d
    return (
      Math.max(support(a, x, y, z), support(a + 16, x, y, z)) +
        Math.max(support(b, -x, -y, -z), support(b + 16, -x, -y, -z)) <
      0.0001
    )
  }
  function check(stacked, p) {
    update(p, stacked)
    if (!r.every(Number.isFinite)) throw Error('Invalid vertex')
    active.length = 0
    for (let i = 0; i < count - 1; i++) {
      const a = i * 16,
        b = a + 16
      if (r[a + 11] === 2 || r[b + 11] === 2 || (!r[a + 3] && !r[b + 3])) continue
      for (let k = 0; k < 3; k++) {
        const ra =
            r[a + 3] *
            Math.sqrt(
              Math.max(0, 1 - (r[a + 12 + k] / Math.hypot(r[a + 12], r[a + 13], r[a + 14])) ** 2),
            ),
          rb =
            r[b + 3] *
            Math.sqrt(
              Math.max(0, 1 - (r[b + 12 + k] / Math.hypot(r[b + 12], r[b + 13], r[b + 14])) ** 2),
            )
        bounds[i * 6 + k] = Math.min(r[a + k] - ra, r[b + k] - rb)
        bounds[i * 6 + k + 3] = Math.max(r[a + k] + ra, r[b + k] + rb)
      }
      active.push(i)
    }
    let failed = 0
    for (let j = 0; j < active.length; j++) {
      const i = active[j],
        ia = i * 6,
        a = i * 16
      for (let k = j + 1; k < active.length; k++) {
        const l = active[k],
          ib = l * 6,
          b = l * 16
        if (
          bounds[ia + 3] < bounds[ib] ||
          bounds[ib + 3] < bounds[ia] ||
          bounds[ia + 4] < bounds[ib + 1] ||
          bounds[ib + 4] < bounds[ia + 1] ||
          bounds[ia + 5] < bounds[ib + 2] ||
          bounds[ib + 5] < bounds[ia + 2]
        )
          continue
        // Even immediate neighbors must stay on opposite sides of their common plane.
        if (
          divides(a, b, r[a + 28], r[a + 29], r[a + 30]) ||
          divides(a, b, r[b + 12], r[b + 13], r[b + 14]) ||
          divides(a, b, -r[a + 12], -r[a + 13], -r[a + 14]) ||
          divides(a, b, -r[b + 28], -r[b + 29], -r[b + 30]) ||
          divides(a, b, r[b] - r[a + 16], r[b + 1] - r[a + 17], r[b + 2] - r[a + 18]) ||
          divides(a, b, r[b + 16] - r[a], r[b + 17] - r[a + 1], r[b + 18] - r[a + 2]) ||
          divides(
            a,
            b,
            r[b] + r[b + 16] - r[a] - r[a + 16],
            r[b + 1] + r[b + 17] - r[a + 1] - r[a + 17],
            r[b + 2] + r[b + 18] - r[a + 2] - r[a + 18],
          )
        )
          continue
        if (!failed) console.error({ compact, stacked, progress: p, rings: [i, l] })
        failed++
      }
    }
    return failed
  }
  let failures = 0
  for (let frame = 0; frame <= samples; frame++) {
    const p = frame / samples
    failures += check(false, p)
    failures += check(true, p)
  }
  console.log({ compact, count, samples, failures })
  if (failures) process.exitCode = 1
}
