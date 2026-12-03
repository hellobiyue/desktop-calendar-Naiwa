import type { DateCell } from './holidays.ts'
import type { Direction, Month } from './calendar.ts'
import { skins } from './skins.ts'
import { paintMilkCharacter, warmMilkFamily } from './milk-family.tsx'
import type { MilkMood } from './milk-family.tsx'
import type { SkinId } from './skins.ts'

const width = 360
const height = 315
const columns = 48
const rows = 24
const stride = columns + 1
const count = stride * (rows + 1)
const atlasScale = 2

export type ClothInput = {
  direction: Direction; progress: number; gripX: number; gripY: number; pointerY: number
}

export type ClothPages = {
  first: Month; second: Month; firstCells: DateCell[]; secondCells: DateCell[]
  firstMood: MilkMood; secondMood: MilkMood; today: string; selection: string; skin: SkinId
}

const vertexSource = `
attribute vec3 aPosition;
attribute vec2 aUv;
attribute vec3 aNormal;
varying vec2 vUv;
varying vec3 vNormal;
varying float vHeight;
void main() {
  float perspective = 1.0 + aPosition.z / 2250.0;
  vec2 position = (aPosition.xy - vec2(180.0,157.5)) * perspective;
  gl_Position = vec4(position.x / 180.0, -position.y / 157.5, -aPosition.z / 220.0, 1.0);
  vUv = aUv;
  vNormal = aNormal;
  vHeight = aPosition.z;
}
`

const fragmentSource = `
precision mediump float;
uniform sampler2D uAtlas;
uniform float uLight;
varying vec2 vUv;
varying vec3 vNormal;
varying float vHeight;
void main() {
  vec3 texel = texture2D(uAtlas, vUv).rgb;
  vec3 normal = normalize(vNormal);
  vec3 ray = normalize(vec3(-0.48, -0.32, 1.0));
  vec3 halfRay = normalize(ray + vec3(0.0,0.0,1.0));
  float diffuse = dot(normal, ray) - ray.z;
  vec2 rayDelta = normal.xy - halfRay.xy;
  float crossWeave = exp(-14.0 * rayDelta.x * rayDelta.x - 105.0 * rayDelta.y * rayDelta.y);
  float baseline = exp(-14.0 * halfRay.x * halfRay.x - 105.0 * halfRay.y * halfRay.y);
  float nearFold = exp(-48.0 * (vUv.x - 0.5) * (vUv.x - 0.5));
  float shine = max(0.0, crossWeave - baseline) * 0.23 * nearFold;
  float occlusion = clamp(max(0.0, -vHeight) / 130.0, 0.0, 0.14);
  vec3 shade = texel * (1.0 + uLight * (diffuse * 0.57 - occlusion));
  shade += uLight * shine * vec3(1.0,0.88,0.78) * (0.33 + texel * 0.40);
  gl_FragColor = vec4(shade,1.0);
}
`

const illustrationCache = new Map<SkinId, HTMLImageElement>()
export function warmClothImages() {
  warmMilkFamily()
  for (const skin of Object.keys(skins) as SkinId[]) {
    if (illustrationCache.has(skin)) continue
    const image = new Image()
    image.src = skins[skin].image
    illustrationCache.set(skin, image)
  }
}

function rectangle(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number,
  radii: number | number[], color: string) {
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, radii)
  ctx.fillStyle = color
  ctx.fill()
}

function paintPage(ctx: CanvasRenderingContext2D, month: Month, cells: DateCell[], mood: MilkMood, pages: ClothPages) {
  const { colors } = skins[pages.skin]
  ctx.fillStyle = colors.paper
  ctx.fillRect(0, 0, width, height)
  ctx.save()
  rectangle(ctx, 15, 0, 330, 89, [19, 19, 13, 13], colors.hero)
  ctx.clip()
  const image = illustrationCache.get(pages.skin)
  if (image?.complete && image.naturalWidth) ctx.drawImage(image, 15, 0, 330, 89)
  if (pages.skin === 'milk-family') paintMilkCharacter(ctx, month.month, mood)
  ctx.restore()

  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'
  ctx.fillStyle = colors.muted
  ctx.font = '600 11px "Microsoft YaHei UI", sans-serif'
  ctx.letterSpacing = '1.87px'
  ctx.fillText(month.year + ' 年', 33, 25)
  ctx.letterSpacing = '-3.4px'
  ctx.font = '49px Georgia, serif'
  ctx.fillStyle = colors.ink
  const number = String(month.month).padStart(2, '0')
  ctx.fillText(number, 33, 68)
  const labelX = 42 + ctx.measureText(number).width
  ctx.letterSpacing = '0px'
  ctx.font = '600 13px "Microsoft YaHei UI", sans-serif'
  ctx.fillText('月', labelX, 68)

  ctx.fillStyle = colors.trim
  ctx.fillRect(15, 118, 330, 1)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = '600 11px "Microsoft YaHei UI", sans-serif'
  const cellWidth = 330 / 7
  for (const [column, weekday] of Array.from('一二三四五六日').entries()) {
    ctx.fillStyle = column < 5 ? colors.muted : colors.accent
    ctx.fillText(weekday, 15 + (column + .5) * cellWidth, 104)
  }

  for (const [index, day] of cells.entries()) {
    const x = 15 + (index % 7 + .5) * cellWidth
    const y = 122 + (Math.floor(index / 7) + .5) * (181 / 6)
    const numberY = day.caption ? y - 6 : y
    const boxHeight = day.caption ? 18 : 25
    const boxWidth = day.caption ? 24 : 27
    const today = day.key === pages.today
    const selected = day.inMonth && day.key === pages.selection
    if (selected || today) {
      if (today && selected && !day.caption) {
        ctx.beginPath()
        ctx.roundRect(x - 16, numberY - 15, 32, 30, 10)
        ctx.strokeStyle = colors.accent
        ctx.stroke()
      }
      rectangle(ctx, x - boxWidth / 2, numberY - boxHeight / 2, boxWidth, boxHeight, 8, today ? colors.accent : colors.select)
      if (today && selected && day.caption) {
        ctx.beginPath()
        ctx.roundRect(x - boxWidth / 2 + 1.5, numberY - boxHeight / 2 + 1.5, boxWidth - 3, boxHeight - 3, 6.5)
        ctx.strokeStyle = colors.paper
        ctx.stroke()
      }
      if (selected && !today) {
        ctx.strokeStyle = colors.accent
        ctx.stroke()
      }
    }
    ctx.fillStyle = today ? colors.onAccent : day.inMonth ? colors.ink : colors.overflow
    ctx.font = (day.inMonth ? '600' : '400') + ' 14px "Segoe UI", sans-serif'
    ctx.fillText(String(day.number), x, numberY + (day.caption ? 0 : 1))
    if (day.caption) {
      ctx.font = (day.festival ? '600' : '400') + ' 9px "Microsoft YaHei UI", sans-serif'
      ctx.fillStyle = day.festival ? colors.accent : colors.muted
      ctx.fillText(day.caption, x, y + 10.5)
    }
    if (day.mark) {
      const markerX = x + cellWidth / 2 - 6
      const markerY = y - 6.5
      rectangle(ctx, markerX - 5, markerY - 5.5, 10, 11, 3, day.mark === 'off' ? colors.restBg : colors.select)
      ctx.font = '600 9px "Microsoft YaHei UI", sans-serif'
      ctx.fillStyle = day.mark === 'off' ? colors.restInk : colors.accent
      ctx.fillText(day.mark === 'off' ? '休' : '班', markerX, markerY + .5)
    }
  }
}

function shader(gl: WebGLRenderingContext, kind: number, code: string) {
  const result = gl.createShader(kind)!
  gl.shaderSource(result, code)
  gl.compileShader(result)
  if (!gl.getShaderParameter(result, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(result) ?? 'Shader failed')
  return result
}

// Each interior particle is coupled to four structural and four diagonal neighbors.
// Damped Verlet integration propagates changes to the mouse load through the sheet.
class Cloth {
  private current = new Float32Array(count * 3)
  private previous = new Float32Array(count * 3)
  private next = new Float32Array(count * 3)

  clear() {
    this.current.fill(0)
    this.previous.fill(0)
    this.next.fill(0)
  }

  step(input: ClothInput, suppleness: number) {
    const { direction, progress, gripX, gripY, pointerY } = input
    const envelope = Math.sin(Math.PI * progress)
    const grip = (direction === 1 ? 0 : width) + gripX
    const seam = width
    const verticalLoad = Math.max(-15, Math.min(15, pointerY - gripY)) * .48
    const lift = suppleness * 1.34 * envelope
    for (let row = 0; row <= rows; row++) {
      const y = row / rows * height
      for (let column = 0; column <= columns; column++) {
        const x = column / columns * 2 * width
        const i = column + row * stride
        const offset = i * 3
        const spread = (y - gripY) / height
        const pin = Math.exp(-((x - grip) ** 2 + (y - gripY) ** 2) / 850)
        const crease = (x - seam + direction * (spread * 66 - (progress - .5) * 38)) / 82
        const falloff = Math.exp(-(crease ** 2))
        const swell = falloff - .23 * Math.exp(-((crease + direction * .94) ** 2))
        const bend = Math.sin(spread * Math.PI * 1.34 + direction * (progress - .5) * 1.3)
        const material = 1 - pin * .93
        const targetX = direction * lift * .28 * bend * falloff * material
        const targetY = (verticalLoad * Math.exp(-(((x - grip) / 148) ** 2)) + lift * .09 * bend * falloff) * material
        const targetZ = lift * swell * (.71 + .23 * bend) * material
        const top = row === 0 ? i : i - stride
        const bottom = row === rows ? i : i + stride
        const left = column === 0 ? 0 : -1
        const right = column === columns ? 0 : 1
        for (let axis = 0; axis < 3; axis++) {
          const here = offset + axis
          const at = (particle: number) => this.current[particle * 3 + axis]
          const structural = (at(i + left) + at(i + right) + at(top) + at(bottom)) * .25
          const shear = (at(top + left) + at(top + right) + at(bottom + left) + at(bottom + right)) * .25
          const value = this.current[here]
          const target = axis === 0 ? targetX : axis === 1 ? targetY : targetZ
          this.next[here] = value + .47 * (value - this.previous[here])
            + .25 * (structural - value) + .09 * (shear - value)
            + (.21 + pin * .24) * (target - value)
        }
      }
    }
    const spare = this.previous
    this.previous = this.current
    this.current = this.next
    this.next = spare
  }

  vertices(output: Float32Array, input: ClothInput) {
    const travel = input.direction === 1 ? -width * input.progress : width * (input.progress - 1)
    for (let row = 0; row <= rows; row++) {
      for (let column = 0; column <= columns; column++) {
        const i = column + row * stride
        const offset = i * 3
        const index = i * 8
        const u = column / columns
        const v = row / rows
        const left = Math.max(0, column - 1) + row * stride
        const right = Math.min(columns, column + 1) + row * stride
        const top = column + Math.max(0, row - 1) * stride
        const bottom = column + Math.min(rows, row + 1) * stride
        const enclosingWidth = (right - left) * width * 2 / columns
        const enclosingHeight = (bottom - top) / stride * height / rows
        output[index] = u * width * 2 + travel + this.current[offset]
        output[index + 1] = v * height + this.current[offset + 1]
        output[index + 2] = this.current[offset + 2]
        output[index + 3] = u
        output[index + 4] = v
        output[index + 5] = (this.current[left * 3 + 2] - this.current[right * 3 + 2]) / enclosingWidth
        output[index + 6] = (this.current[top * 3 + 2] - this.current[bottom * 3 + 2]) / enclosingHeight
        output[index + 7] = 1
      }
    }
  }
}

export class SilkRenderer {
  private gl: WebGLRenderingContext
  private program: WebGLProgram
  private buffer: WebGLBuffer
  private indexBuffer: WebGLBuffer
  private texture: WebGLTexture
  private light: WebGLUniformLocation | null
  private readonly mesh = new Cloth()
  private readonly vertices = new Float32Array(count * 8)
  private readonly indexCount = columns * rows * 6
  private skin: SkinId = 'peach-pond'

  constructor(private readonly canvas: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl', { alpha: true, antialias: true, premultipliedAlpha: false })
    if (!gl) throw new Error('WebGL unavailable')
    this.gl = gl
    this.program = gl.createProgram()!
    const vertex = shader(gl, gl.VERTEX_SHADER, vertexSource)
    const fragment = shader(gl, gl.FRAGMENT_SHADER, fragmentSource)
    gl.attachShader(this.program, vertex)
    gl.attachShader(this.program, fragment)
    gl.linkProgram(this.program)
    gl.deleteShader(vertex)
    gl.deleteShader(fragment)
    if (!gl.getProgramParameter(this.program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(this.program) ?? 'Link failed')
    gl.useProgram(this.program)
    this.light = gl.getUniformLocation(this.program, 'uLight')
    this.buffer = gl.createBuffer()!
    this.indexBuffer = gl.createBuffer()!
    this.texture = gl.createTexture()!
    const indices: number[] = []
    for (let row = 0; row < rows; row++) {
      for (let column = 0; column < columns; column++) {
        const i = column + row * stride
        indices.push(i, i + 1, i + stride, i + 1, i + stride + 1, i + stride)
      }
    }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.indexBuffer)
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(indices), gl.STATIC_DRAW)
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer)
    gl.bufferData(gl.ARRAY_BUFFER, this.vertices.byteLength, gl.DYNAMIC_DRAW)
    for (const [name, size, offset] of [['aPosition', 3, 0], ['aUv', 2, 3], ['aNormal', 3, 5]] as const) {
      const location = gl.getAttribLocation(this.program, name)
      gl.enableVertexAttribArray(location)
      gl.vertexAttribPointer(location, size, gl.FLOAT, false, 32, offset * 4)
    }
    gl.bindTexture(gl.TEXTURE_2D, this.texture)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.clearColor(0, 0, 0, 0)
  }

  setPages(pages: ClothPages) {
    this.skin = pages.skin
    const atlas = document.createElement('canvas')
    atlas.width = width * 2 * atlasScale
    atlas.height = height * atlasScale
    const ctx = atlas.getContext('2d', { alpha: false })!
    ctx.scale(atlasScale, atlasScale)
    paintPage(ctx, pages.first, pages.firstCells, pages.firstMood, pages)
    ctx.translate(width, 0)
    paintPage(ctx, pages.second, pages.secondCells, pages.secondMood, pages)
    this.gl.texImage2D(this.gl.TEXTURE_2D, 0, this.gl.RGBA, this.gl.RGBA, this.gl.UNSIGNED_BYTE, atlas)
  }

  reset() {
    this.mesh.clear()
  }

  draw(input: ClothInput, frames: number) {
    const { gl, canvas } = this
    const ratio = Math.min(2, devicePixelRatio)
    const w = Math.round(width * ratio), h = Math.round(height * ratio)
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w
      canvas.height = h
    }
    gl.viewport(0, 0, w, h)
    const { wave, highlight } = skins[this.skin].motion
    for (let i = 0; i < frames; i++) this.mesh.step(input, wave)
    this.mesh.vertices(this.vertices, input)
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.vertices)
    gl.uniform1f(this.light, highlight)
    gl.clear(gl.COLOR_BUFFER_BIT)
    gl.drawElements(gl.TRIANGLES, this.indexCount, gl.UNSIGNED_SHORT, 0)
  }

  destroy() {
    const { gl } = this
    gl.deleteBuffer(this.buffer)
    gl.deleteBuffer(this.indexBuffer)
    gl.deleteTexture(this.texture)
    gl.deleteProgram(this.program)
  }
}
