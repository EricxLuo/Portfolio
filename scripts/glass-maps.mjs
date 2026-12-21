/**
 * Rebuild the optical maps with the LiquidGlass 1.0.3 WebGL shaders (MIT).
 * https://github.com/ybouane/liquidglass
 *
 * Optional asset step only. With Playwright and Chrome available, unpack
 * 'npm pack @ybouane/liquidglass@1.0.3 --ignore-scripts' in a scratch folder,
 * then run node scripts/glass-maps.mjs <path-to-unpacked-package>.
 *
 * Render refraction vectors and reflections once per shape. The browser can
 * then refract the actual moving backdrop without taking DOM screenshots.
 */
import { mkdir, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { glass, maps as shapes } from '../src/glass-settings.mjs'

const { chromium } = createRequire(import.meta.url)('playwright')
const dir = process.argv[2]
const { VS_GLASS, FS_GLASS } = await import(pathToFileURL(resolve(dir, 'dist/shaders.js')))
const output = new URL('../public/art/glass/', import.meta.url)
await mkdir(output, { recursive: true })
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })

try {
  const page = await browser.newPage()
  const maps = await page.evaluate(
    ({ vertex, fragment, glass, shapes }) => {
      const canvas = document.createElement('canvas')
      const gl = canvas.getContext('webgl', { antialias: false, preserveDrawingBuffer: true })
      const program = gl.createProgram()
      function attach(type, code) {
        const shader = gl.createShader(type)
        gl.shaderSource(shader, code)
        gl.compileShader(shader)
        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader))
        gl.attachShader(program, shader)
      }
      attach(gl.VERTEX_SHADER, vertex)
      // Preserve the shader's separate sample positions for R, G and B.
      // The lighting pass runs on black to isolate Fresnel reflections.
      const marker = 'vec2 base = v_screenUV + refr + micro;'
      if (!fragment.includes(marker)) throw Error('Unexpected LiquidGlass shader version')
      attach(
        gl.FRAGMENT_SHADER,
        fragment.replace('void main()', 'uniform float channel, mapRange;\nvoid main()').replace(
          marker,
          `${marker}
            if (channel < 2.0) {
              vec2 offset = (base - v_screenUV + channel * caD) / pxToUV;
              gl_FragColor = vec4(0.5 + offset / mapRange, 0., 1.);
              return;
            }`,
        ),
      )
      gl.linkProgram(program)
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program))
      gl.useProgram(program)
      const pos = gl.getAttribLocation(program, 'a_pos')
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
      gl.bufferData(
        gl.ARRAY_BUFFER,
        new Float32Array([-0.5, -0.5, 0.5, -0.5, -0.5, 0.5, 0.5, 0.5]),
        gl.STATIC_DRAW,
      )
      gl.enableVertexAttribArray(pos)
      gl.vertexAttribPointer(pos, 2, gl.FLOAT, false, 0, 0)
      gl.bindTexture(gl.TEXTURE_2D, gl.createTexture())
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA,
        1,
        1,
        0,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        new Uint8Array([0, 0, 0, 255]),
      )
      const u = (name) => gl.getUniformLocation(program, 'u_' + name)
      const maps = {}
      function render(name, { width, height, range }) {
        canvas.width = width
        canvas.height = height
        gl.viewport(0, 0, width, height)
        gl.uniform2f(u('size'), width, height)
        gl.uniform2f(u('res'), width, height)
        gl.uniform2f(u('center'), width / 2, height / 2)
        gl.uniform1f(u('radius'), glass.cornerRadius)
        gl.uniform1f(u('zRadius'), glass.zRadius)
        gl.uniform1f(u('bevelMode'), glass.bevelMode)
        gl.uniform1f(u('refract'), glass.refraction)
        gl.uniform1f(u('chroma'), glass.chromAberration)
        gl.uniform1f(u('edgeHL'), glass.edgeHighlight)
        gl.uniform1f(u('spec'), glass.specular)
        gl.uniform1f(u('fresnel'), glass.fresnel)
        gl.uniform1f(u('distort'), glass.distortion)
        gl.uniform1f(u('alpha'), glass.opacity)
        gl.uniform1f(u('sat'), glass.saturation)
        gl.uniform1f(u('brightness'), glass.brightness)
        gl.uniform1f(u('shadowAlpha'), glass.shadowOpacity)
        gl.uniform1f(u('shadowSpread'), glass.shadowSpread)
        gl.uniform1f(gl.getUniformLocation(program, 'mapRange'), range)
        for (const [pass, channel] of Object.entries({ red: 1, offset: 0, blue: -1, light: 2 })) {
          gl.uniform1f(gl.getUniformLocation(program, 'channel'), channel)
          gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
          const image = document.createElement('canvas')
          image.width = width
          image.height = height
          const ctx = image.getContext('2d')
          ctx.drawImage(canvas, 0, 0)
          const data = ctx.getImageData(0, 0, width, height)
          const pixels = data.data
          for (let i = 0; i < pixels.length; i += 4) {
            if (pass === 'light') {
              pixels[i + 3] = (pixels[i] * pixels[i + 3]) / 255
              pixels[i] = pixels[i + 1] = pixels[i + 2] = 255
            } else if (pixels[i + 3] === 0) {
              pixels[i] = pixels[i + 1] = 128
              pixels[i + 3] = 255
            }
          }
          ctx.putImageData(data, 0, 0)
          maps[name + '-' + pass] = image.toDataURL().split(',')[1]
        }
      }
      for (const [name, shape] of Object.entries(shapes)) render(name, shape)
      return maps
    },
    { vertex: VS_GLASS, fragment: FS_GLASS, glass, shapes },
  )
  for (const [name, content] of Object.entries(maps))
    await writeFile(new URL(name + '.png', output), Buffer.from(content, 'base64'))
} finally {
  await browser.close()
}
