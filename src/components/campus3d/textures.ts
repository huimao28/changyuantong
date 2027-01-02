import * as THREE from 'three'
import { GATE_SIGN_H, GATE_SIGN_RGBA_B64, GATE_SIGN_W } from './gateSign'

// RN 无 Canvas：立面/铺装/球场贴图全部用 DataTexture 逐像素程序化生成，
// 规则与空间版一致（512²、每 repeat 8 窗、窗宽 44 间距 62 左距 14 等）。

type RGBA = [number, number, number, number]

const hex = (h: string): RGBA => [
  parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16), 255,
]
const mix = (a: RGBA, b: RGBA, t: number): RGBA => [
  Math.round(a[0] + (b[0] - a[0]) * t),
  Math.round(a[1] + (b[1] - a[1]) * t),
  Math.round(a[2] + (b[2] - a[2]) * t),
  255,
]

class Painter {
  data: Uint8Array
  constructor(public w: number, public h: number, base: string) {
    this.data = new Uint8Array(w * h * 4)
    const c = hex(base)
    for (let i = 0; i < w * h; i++) this.data.set(c, i * 4)
  }
  /** y 自上而下（与 Canvas 习惯一致），内部翻转行序适配 DataTexture。 */
  set(x: number, y: number, c: RGBA) {
    if (x < 0 || x >= this.w || y < 0 || y >= this.h) return
    const row = this.h - 1 - y
    this.data.set(c, (row * this.w + x) * 4)
  }
  blend(x: number, y: number, c: RGBA, alpha: number) {
    if (x < 0 || x >= this.w || y < 0 || y >= this.h) return
    const row = this.h - 1 - y
    const i = (row * this.w + x) * 4
    for (let k = 0; k < 3; k++) {
      this.data[i + k] = Math.round(this.data[i + k] * (1 - alpha) + c[k] * alpha)
    }
  }
  rect(x: number, y: number, w: number, h: number, c: RGBA, alpha = 1) {
    for (let j = Math.round(y); j < Math.round(y + h); j++) {
      for (let i = Math.round(x); i < Math.round(x + w); i++) {
        if (alpha >= 1) this.set(i, j, c)
        else this.blend(i, j, c, alpha)
      }
    }
  }
  texture(): THREE.DataTexture {
    const tex = new THREE.DataTexture(this.data, this.w, this.h, THREE.RGBAFormat)
    tex.colorSpace = THREE.SRGBColorSpace
    tex.wrapS = THREE.RepeatWrapping
    tex.wrapT = THREE.ClampToEdgeWrapping
    tex.anisotropy = 4
    tex.needsUpdate = true
    return tex
  }
}

const WIN_TOP = hex('#4d6d80')
const WIN_MID = hex('#2b3f4a')
const WIN_BOT = hex('#1d2c35')
const BLACK: RGBA = [0, 0, 0, 255]
const WHITE: RGBA = [255, 255, 255, 255]

/**
 * 建筑立面：横向一 repeat 8 窗（窗宽 44、间距 62、左距 14），
 * 纵向整楼高一张、按层分格，窗高为层高 60%、顶距 20%。
 */
export function facadeTexture(base: string, floors: number, redBand = false): THREE.DataTexture {
  const S = 512
  const p = new Painter(S, S, base)
  const floorH = S / Math.max(1, floors)
  const winH = floorH * 0.6
  for (let f = 0; f < floors; f++) {
    const top = f * floorH + floorH * 0.2
    for (let i = 0; i < 8; i++) {
      const x = 14 + i * 62
      for (let y = 0; y < winH; y++) {
        const t = y / Math.max(1, winH - 1)
        const c = t < 0.5 ? mix(WIN_TOP, WIN_MID, t * 2) : mix(WIN_MID, WIN_BOT, (t - 0.5) * 2)
        p.rect(x, top + y, 44, 1, c)
      }
      p.rect(x, top, 44, 4, WHITE, 0.2) // 顶部高光
      p.rect(x + 21, top, 2, winH, BLACK, 0.35) // 中央竖框
    }
    p.rect(0, (f + 1) * floorH - 3, S, 3, BLACK, 0.1) // 层间线
  }
  for (let x = 0; x < S; x += 64) p.rect(x, 0, 2, S, BLACK, 0.07) // 竖缝
  if (redBand) {
    for (const x of [0, 246, 492]) {
      p.rect(x, 0, 20, S, hex('#a63a2c'))
      p.rect(x + 20, 0, 3, S, BLACK, 0.18)
    }
  }
  return p.texture()
}

/** 图书馆红砖：16px 横缝、64px 竖缝错行 32、浅色斑点。 */
export function brickTexture(): THREE.DataTexture {
  const S = 512
  const p = new Painter(S, S, '#8e4a38')
  let seed = 7
  const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646 }
  for (let i = 0; i < 2600; i++) {
    p.rect(rnd() * S, rnd() * S, 3 + rnd() * 9, 2 + rnd() * 4, [255, 190, 150, 255], 0.1)
  }
  for (let y = 0; y < S; y += 16) {
    p.rect(0, y, S, 2, [60, 25, 18, 255], 0.35)
    const off = (y / 16) % 2 === 0 ? 0 : 32
    for (let x = off; x < S; x += 64) p.rect(x, y, 2, 16, [60, 25, 18, 255], 0.35)
  }
  const tex = p.texture()
  tex.wrapT = THREE.RepeatWrapping
  return tex
}

/** 广场铺装：#d9d5c9 + 64px 网格线。 */
export function plazaTexture(): THREE.DataTexture {
  const S = 512
  const p = new Painter(S, S, '#d9d5c9')
  for (let i = 0; i <= S; i += 64) {
    p.rect(i - 1, 0, 2, S, BLACK, 0.12)
    p.rect(0, i - 1, S, 2, BLACK, 0.12)
  }
  const tex = p.texture()
  tex.wrapT = THREE.RepeatWrapping
  return tex
}

/** 球场面层 + 白线（篮球/羽毛球/网球观感区分）。 */
export function courtTexture(base: string, kind: 'basketball' | 'badminton' | 'tennis'): THREE.DataTexture {
  const W = 512, H = 256
  const p = new Painter(W, H, base)
  const line = (x: number, y: number, w: number, h: number) => p.rect(x, y, w, h, WHITE, 0.92)
  line(14, 14, W - 28, 4); line(14, H - 18, W - 28, 4)
  line(14, 14, 4, H - 28); line(W - 18, 14, 4, H - 28)
  line(W / 2 - 2, 14, 4, H - 28)
  if (kind === 'basketball') {
    for (let a = 0; a < Math.PI * 2; a += 0.01) {
      p.rect(W / 2 + Math.cos(a) * 42 - 2, H / 2 + Math.sin(a) * 42 - 2, 4, 4, WHITE, 0.92)
    }
    line(14, H / 2 - 52, 96, 4); line(14, H / 2 + 48, 96, 4); line(106, H / 2 - 52, 4, 104)
    line(W - 110, H / 2 - 52, 96, 4); line(W - 110, H / 2 + 48, 96, 4); line(W - 110, H / 2 - 52, 4, 104)
  } else if (kind === 'tennis') {
    line(14, 44, W - 28, 4); line(14, H - 48, W - 28, 4)
    line(150, 44, 4, H - 88); line(W - 154, 44, 4, H - 88)
    line(150, H / 2 - 2, W - 300, 4)
  } else {
    for (const x of [90, 170, W - 174, W - 94]) line(x, 14, 4, H - 28)
    line(14, 40, W - 28, 4); line(14, H - 44, W - 28, 4)
  }
  return p.texture()
}

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
function decodeB64(s: string): Uint8Array {
  const out = new Uint8Array((s.length / 4) * 3)
  let o = 0
  for (let i = 0; i < s.length; i += 4) {
    const a = B64.indexOf(s[i]), b = B64.indexOf(s[i + 1])
    const c = s[i + 2] === '=' ? 0 : B64.indexOf(s[i + 2])
    const d = s[i + 3] === '=' ? 0 : B64.indexOf(s[i + 3])
    out[o++] = (a << 2) | (b >> 4)
    if (s[i + 2] !== '=') out[o++] = ((b & 15) << 4) | (c >> 2)
    if (s[i + 3] !== '=') out[o++] = ((c & 3) << 6) | d
  }
  return out.subarray(0, o)
}

/** 校门横梁「常 德 学 院」深青宋体字贴图。 */
export function gateSignTexture(): THREE.DataTexture {
  const raw = decodeB64(GATE_SIGN_RGBA_B64)
  // DataTexture 首行在底部，翻转行序让字正立
  const data = new Uint8Array(raw.length)
  const rowBytes = GATE_SIGN_W * 4
  for (let y = 0; y < GATE_SIGN_H; y++) {
    data.set(raw.subarray(y * rowBytes, (y + 1) * rowBytes), (GATE_SIGN_H - 1 - y) * rowBytes)
  }
  const tex = new THREE.DataTexture(data, GATE_SIGN_W, GATE_SIGN_H, THREE.RGBAFormat)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  tex.needsUpdate = true
  return tex
}
