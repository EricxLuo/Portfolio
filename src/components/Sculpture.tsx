import { createWire, glide, smooth } from './signature'
const pi = Math.PI

const vertex = `#version 300 es
precision highp float;
layout(location=0) in vec2 strip;
layout(location=1) in vec4 centerA;
layout(location=2) in vec4 sideA;
layout(location=3) in vec4 upA;
layout(location=4) in vec4 axisA;
layout(location=5) in vec4 centerB;
layout(location=6) in vec4 sideB;
layout(location=7) in vec4 upB;
layout(location=8) in vec4 axisB;
uniform vec4 view;
uniform vec2 origin;
uniform mat3 transform;
uniform vec4 cursor;
uniform float hover;
out vec2 screen;
out vec3 normal;
out vec3 world;
out float v;
out float u;

void main(){
  // Inactive end caps sit outside the clip volume while a seam is sealed.
  if (upA.w>1.5 || upB.w>1.5) { gl_Position=vec4(2.,2.,2.,1.); return; }
  vec4 center=mix(centerA,centerB,strip.y);
  vec4 side=mix(sideA,sideB,strip.y);
  vec4 up=mix(upA,upB,strip.y);
  vec4 axis=mix(axisA,axisB,strip.y);
  u=axis.w;
  v=strip.x;
  vec3 radial=side.xyz*cos(v+u)+up.xyz*sin(v+u);
  normal=transform*(radial*side.w+axis.xyz*up.w);
  vec3 p=transform*(center.xyz+radial*center.w);
  world=p/mix(vec3(250.,250.,520.),vec3(100.),view.w);
  float perspective=1.-world.z*.045*view.w;
  screen=origin+p.xy*view.z/perspective;
  // A shallow local lift follows the pointer across the finished pen strokes.
  vec2 delta=(cursor.xy-screen)/cursor.z;
  screen+=hover*cursor.z*(delta*.05+vec2(0.,.017))*exp(-2.8*dot(delta,delta));
  gl_Position=vec4(screen*2./view.xy+vec2(-1.,1.),-p.z/1200.,1.);
}`
const fragment = `#version 300 es
precision highp float;
in vec3 normal;
in vec2 screen;
uniform vec4 cursor;
in vec3 world;
in float v;
in float u;
uniform vec4 view;
uniform float finish;
uniform float dock;
out vec4 color;
float band(float value,float center,float width){
  float d=(value-center)/width;
  return exp(-d*d);
}
void main(){
  vec3 n=normalize(normal);
  vec2 delta=(cursor.xy-screen)/cursor.z;
  float nearby=cursor.w*exp(-dot(delta,delta)*1.3);
  // Bend the reflected softboxes towards the pointer in a local patch.
  vec3 eye=normalize(vec3(delta*nearby*.62,1.)-world/22.);
  float edge=clamp(dot(n,eye),0.,1.);
  vec3 r=reflect(-eye,n);
  float s=dot(r,normalize(vec3(.55,.96,.25)));
  float groove=v*82.;
  float visibility=(1.-smoothstep(1.,4.,fwidth(groove)))*smoothstep(.145,.64,view.w);
  float ridge=visibility*sin(groove);
  float light=.065 + .13*(n.y+.6) + .10*edge;
  light+=.64*band(s+.055*ridge,.44,.44)+.52*band(s,.62,.08);
  light+=.40*band(s+.035*ridge,-.48,.12)+.36*band(r.x,-.88,.22);
  light+=.50*band(r.z+.05*ridge,.28,.09)*smoothstep(-.3,.9,r.x);
  light*=.88+.12*cos(3.*u+v)*smoothstep(.145,.64,view.w);
  light*=.56+.44*smoothstep(-1.25,.8,world.z);
  light*=1.-.55*visibility*pow(.5+.5*cos(groove),3.);
  light+=.22*visibility*pow(.5+.5*ridge,5.);
  light+=.44*pow(1.-edge,3.);
  vec3 metal=vec3(.94,.96,1.)*light;
  metal+=vec3(.45,.12,.035)*band(r.y,-.87,.12)*smoothstep(-1.,1.,world.x);
  float strip=band(r.y,.54,.115)+.82*band(r.x,-.65,.12)+.9*band(r.y,-.86,.08);
  float rim=band(r.z,.1,.075)+.7*band(r.z,.81,.055);
  vec3 silver=vec3(.91,.95,1.)*(.1+light*.5+strip*.84+rim*.47+pow(1.-edge,2.)*.73);
  silver+=vec3(.25,.085,.035)*band(r.x,.84,.14);
  vec3 softbox=normalize(vec3(delta*1.8,1.));
  float glint=nearby*(.075+.55*pow(max(0.,dot(r,softbox)),14.));
  metal+=vec3(.95,.97,1.)*glint;
  silver+=vec3(1.,.95,.88)*glint;
  // Roll off bright reflections, retaining shape across the highlights.
  silver=min(silver,vec3(.82))+.18*(1.-exp(-max(silver-.82,vec3(0.))*5.5));
  // Soften the smallest highlights when the knot reaches the project header.
  color=vec4(mix(mix(metal,silver,finish),vec3(.89,.91,.94),dock*.12),1.);
}`

export type View = {
  width: number
  height: number
  logoX: number
  logoY: number
  logoSize: number
}

// Column-major rotation. The mesh lives in object coordinates even when the
// backing store shrinks to the small area around the home link.
function orbit(out: Float32Array, yaw: number, pitch: number, roll: number) {
  const a = Math.cos(yaw),
    b = Math.sin(yaw),
    c = Math.cos(pitch),
    d = Math.sin(pitch),
    e = Math.cos(roll),
    f = Math.sin(roll)
  out[0] = e * a + f * d * b
  out[1] = f * a - e * d * b
  out[2] = c * b
  out[3] = -f * c
  out[4] = e * c
  out[5] = d
  out[6] = -e * b + f * d * a
  out[7] = -f * b - e * d * a
  out[8] = c * a
}

const mix = (a: number, b: number, t: number) => a + (b - a) * t
export function createSculpture(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext('webgl2', {
    alpha: true,
    antialias: true,
    powerPreference: 'low-power',
  })
  if (!gl || gl.isContextLost()) return
  const program = gl.createProgram()!
  for (const [kind, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ] as const) {
    const shader = gl.createShader(kind)!
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    gl.attachShader(program, shader)
    gl.deleteShader(shader)
  }
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    console.warn(gl.getProgramInfoLog(program))
    gl.deleteProgram(program)
    return
  }
  gl.useProgram(program)
  const compact = matchMedia('(pointer:coarse)').matches
  const sides = compact ? 32 : 48
  const wire = createWire(compact)
  const strip = gl.createBuffer()
  const vertices = []
  for (let i = 0; i <= sides; i++) {
    const angle = (i * 2 * Math.PI) / sides
    vertices.push(angle, 0, angle, 1)
  }
  // Reuse the ring samples at navigation scale, with fewer angular subdivisions.
  const headerStart = vertices.length / 2
  for (let i = 0; i <= 16; i++) {
    const angle = (i * pi) / 8
    vertices.push(angle, 0, angle, 1)
  }
  gl.bindBuffer(gl.ARRAY_BUFFER, strip)
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(vertices), gl.STATIC_DRAW)
  gl.enableVertexAttribArray(0)
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
  // One instanced triangle strip connects each adjacent pair of rings.
  // Tips shrink to a point, so strips between strokes have zero area.
  const rings = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, rings)
  for (let i = 0; i < 8; i++) {
    gl.enableVertexAttribArray(i + 1)
    gl.vertexAttribPointer(i + 1, 4, gl.FLOAT, false, 64, i * 16)
    gl.vertexAttribDivisor(i + 1, 1)
  }
  gl.enable(gl.DEPTH_TEST)
  const uniform = (key: string) => gl.getUniformLocation(program, key)
  const view = uniform('view'),
    material = uniform('finish'),
    dock = uniform('dock'),
    origin = uniform('origin')

  gl.bufferData(gl.ARRAY_BUFFER, wire.rows.byteLength, gl.DYNAMIC_DRAW)
  const rotation = new Float32Array(9)
  const transform = uniform('transform'),
    hover = uniform('hover'),
    cursor = uniform('cursor')
  const homeSize = 64
  let lastP = -1,
    lastStacked = false,
    small = false
  let x = 0,
    y = 0,
    tx = 0,
    ty = 0,
    near = 0,
    active = 0,
    penX = 0,
    penY = 0,
    pressure = 0,
    lift = 0,
    settled = 0,
    idle = 0
  let lastDraw = -Infinity,
    lastOffset = ''
  function point(e: PointerEvent) {
    if (!active && near < 0.002) {
      x = e.clientX
      y = e.clientY
    }
    tx = e.clientX
    ty = e.clientY
    active = 1
  }
  function reset() {
    active = 0
  }

  function draw(now: number, dt: number, layout: View, p: number, flight: number) {
    const { width, height, logoX, logoY, logoSize } = layout
    const follow = 1 - Math.exp(-dt / 85)
    x = mix(x, tx, follow)
    y = mix(y, ty, follow)
    near = mix(near, active, follow)
    const tracking = Math.abs(tx - x) + Math.abs(ty - y) > 0.2 || Math.abs(active - near) > 0.002
    const docked = flight === 1
    idle += dt * 0.001
    // Let the finished wire catch the light slowly. Fade out the idle
    // movement as writing rewinds or the pointer takes control.
    settled = mix(settled, p === 1 ? 1 : 0, 1 - Math.exp(-dt / 760))
    const resting = p === 1 && lastP === 1 && active === 0 && lift < 0.001
    if (((docked && small) || resting) && now - lastDraw < 31 && !tracking) return true
    lastDraw = now

    const stacked = width < 690 && height > width
    const short = height <= 455
    const knot = 1 - smooth(0.09, 0.57, p)
    const finish = smooth(0.48, 0.96, p)
    const write = smooth(0.4, 1, p)
    const size = Math.min(width * 0.82, height * (short ? 0.62 : 0.72), 800)
    const ink = stacked
      ? Math.min((width * 0.9) / 610, (height * 0.36) / 600)
      : Math.min(width * 0.83, height * (short ? 1.1 : 1.34), 1450) / 1130
    // Frame the initials relative to the finished name. Depending on the
    // viewport the knot itself can be smaller or larger than the lettering.
    const knotScale = mix(size, logoSize, flight) * 0.001465
    // The opening clock already slows down. Keep the final zoom ramp short
    // so the camera is still moving when the last dot lands.
    const scriptScale = ink * mix(1.18, 1, glide(0.535, 1, p, 0.08))
    const scale = mix(knotScale, scriptScale, smooth(0.325, 0.58, p))
    const sx = mix(width / 2, logoX, flight)
    const sy = mix(
      mix(height * (short ? 0.56 : 0.51), height * (stacked ? 0.33 : short ? 0.37 : 0.34), write),
      logoY,
      flight,
    )
    const left = docked ? logoX - homeSize / 2 : 0,
      top = docked ? logoY - homeSize / 2 : 0
    const w = docked ? homeSize : width,
      h = docked ? homeSize : height
    const resolution = docked
      ? 2
      : Math.min(
          Math.max(devicePixelRatio, compact ? 1 : 1.35),
          compact ? 1.65 : 2,
          Math.sqrt(2400000 / (w * h)),
        )
    const rw = Math.round(w * resolution),
      rh = Math.round(h * resolution)
    if (canvas.width !== rw || canvas.height !== rh || small !== docked) {
      canvas.width = rw
      canvas.height = rh
      canvas.style.width = w + 'px'
      canvas.style.height = h + 'px'
      gl!.viewport(0, 0, rw, rh)
    }
    if (small !== docked || docked) {
      const offset = 'translate3d(' + left + 'px,' + top + 'px,0)'
      if (offset !== lastOffset) {
        canvas.style.transform = offset
        lastOffset = offset
      }
    }
    small = docked
    if (lastP !== p || lastStacked !== stacked) {
      wire.update(p, stacked)
      gl!.bufferSubData(gl!.ARRAY_BUFFER, 0, wire.rows)
      lastP = p
      lastStacked = stacked
    }
    const dx = (x / width - 0.5) * near,
      dy = (y / height - 0.5) * near
    // Keep the last point of contact on a fast exit. Ease the pressure off
    // there so the tilt and highlight relax together, even outside the window.
    const halfWidth = ink * (stacked ? 285 : 535)
    const halfHeight = ink * (stacked ? 285 : 135)
    const px = (tx - sx) / halfWidth
    const py = (ty - sy) / halfHeight
    const writing = compact ? 0 : smooth(0.963, 1, p)
    const contact =
      active * writing * (1 - smooth(0.91, 1.24, Math.abs(px))) * (1 - smooth(0.9, 1.48, Math.abs(py)))
    if (contact > 0) {
      const response = lift < 0.001 ? 1 : follow
      penX = mix(penX, px, response)
      penY = mix(penY, py, response)
    }
    pressure = mix(pressure, contact, 1 - Math.exp(-dt / 55))
    lift = mix(lift, pressure, 1 - Math.exp(-dt / (contact < lift ? 125 : 65)))
    const relaxing = Math.abs(lift - contact) + Math.abs(pressure - contact) > 0.001
    const strength = lift * writing
    const sway = settled * smooth(0.9, 1, p) * (1 - strength * 0.8)
    const bob = Math.min(height * 0.006, 5.4) * sway * Math.sin(idle * 1.08)
    const hx = penX * strength,
      hy = penY * strength
    const approach = near * Math.exp(-((x - sx) ** 2 + (y - sy) ** 2) / 9800)
    const spin = 0.32 * idle
    orbit(
      rotation,
      knot *
        (-0.36 +
          dx * 0.48 * (1 - flight) +
          0.18 * Math.sin(idle * 0.81) +
          flight * approach * (x - sx) * 0.003) +
        hx * 0.04 +
        sway * 0.074 * Math.sin(idle * 0.74),
      knot *
        (0.26 +
          dy * 0.42 * (1 - flight) +
          0.14 * Math.cos(idle * 0.65) +
          flight * approach * (y - sy) * 0.003) +
        hy * 0.035 +
        sway * 0.056 * Math.cos(idle * 0.93),
      knot * (0.82 + 0.065 * Math.sin(idle * 0.78) + flight * (0.56 * Math.sin(spin))) +
        hx * 0.007 +
        sway * 0.005 * Math.sin(idle * 0.69),
    )
    gl!.clear(gl!.COLOR_BUFFER_BIT | gl!.DEPTH_BUFFER_BIT)
    gl!.uniformMatrix3fv(transform, false, rotation)
    gl!.uniform4f(view, w, h, scale, knot)
    gl!.uniform2f(origin, sx - left + hx * 5 * ink, -(sy - top + hy * 4 * ink + bob))
    gl!.uniform1f(hover, strength)
    gl!.uniform4f(
      cursor,
      mix(x, sx + penX * halfWidth, writing) - left,
      top - mix(y, sy + penY * halfHeight, writing),
      mix(Math.min(width * 0.34, 236), 62, flight),
      mix(near, lift, writing),
    )
    gl!.uniform1f(material, finish)
    gl!.uniform1f(dock, flight)
    gl!.drawArraysInstanced(
      gl!.TRIANGLE_STRIP,
      docked ? headerStart : 0,
      docked ? 34 : headerStart,
      wire.count - 1,
    )
    return tracking || relaxing || knot > 0 || p === 1
  }
  function release() {
    gl!.deleteBuffer(strip)
    gl!.deleteBuffer(rings)
    gl!.deleteProgram(program)
    canvas.removeAttribute('style')
  }
  return { point, reset, draw, release }
}
