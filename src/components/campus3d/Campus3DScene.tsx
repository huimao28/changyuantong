import { GLView, type ExpoWebGLRenderingContext } from 'expo-gl'
import { useEffect, useRef, useState, type MutableRefObject } from 'react'
import { StyleSheet, Text, View, type GestureResponderEvent, type LayoutChangeEvent } from 'react-native'
import * as THREE from 'three'
import { BUILDINGS, COURTS, HILL, LAKE_PTS, ROADS, type BuildingInfo } from './data'
import { LABELS, SPECIAL_INFO } from './labels'
import { brickTexture, courtTexture, facadeTexture, gateSignTexture, plazaTexture } from './textures'

export type CamState = { pos: [number, number, number]; target: [number, number, number] }

// expo-gl + three 直接渲染（beta9/10 的 @react-three/fiber/native 打开即闪退，
// 已弃用）。视觉规格逐项对齐空间版 chang-de-xue-yuan-3dmo-xing：
// 程序化立面贴图、路网标线、湖山、运动场、实例化树、标签层与毛玻璃 UI。

// ---------- 基础工具 ----------
let seed = 20270102
const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646 }

const matCache = new Map<string, THREE.MeshStandardMaterial>()
function std(color: string, roughness = 0.95, metalness = 0): THREE.MeshStandardMaterial {
  const key = `${color}|${roughness}|${metalness}`
  let m = matCache.get(key)
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color, roughness, metalness })
    matCache.set(key, m)
  }
  return m
}

function mergeGeos(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const parts = geos.map((g) => (g.index ? g.toNonIndexed() : g))
  let total = 0
  for (const g of parts) total += g.attributes.position.count
  const pos = new Float32Array(total * 3)
  const nor = new Float32Array(total * 3)
  const uv = new Float32Array(total * 2)
  let o = 0
  for (const g of parts) {
    const n = g.attributes.position.count
    pos.set(g.attributes.position.array as Float32Array, o * 3)
    nor.set(g.attributes.normal.array as Float32Array, o * 3)
    if (g.attributes.uv) uv.set(g.attributes.uv.array as Float32Array, o * 2)
    o += n
  }
  const out = new THREE.BufferGeometry()
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3))
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  return out
}

/** 水平面片几何（w 沿方向角 φ，d 垂直），中心 (x,z)，高度 y。 */
function flatGeo(x: number, z: number, w: number, d: number, y: number, phi = 0): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(w, d)
  g.rotateX(-Math.PI / 2)
  if (phi) g.rotateY(-phi)
  g.translate(x, y, z)
  return g
}

function addMesh(
  scene: THREE.Scene, geo: THREE.BufferGeometry,
  mat: THREE.Material | THREE.Material[],
  opts: { cast?: boolean; receive?: boolean } = {},
): THREE.Mesh {
  const mesh = new THREE.Mesh(geo, mat)
  mesh.castShadow = opts.cast ?? false
  mesh.receiveShadow = opts.receive ?? true
  scene.add(mesh)
  return mesh
}

function flat(
  scene: THREE.Scene, x: number, z: number, w: number, d: number,
  color: string, y = 0.2, phi = 0,
): THREE.Mesh {
  return addMesh(scene, flatGeo(x, z, w, d, y, phi), std(color, 1))
}

function box(
  scene: THREE.Scene, x: number, y: number, z: number,
  w: number, h: number, d: number,
  mat: THREE.Material | THREE.Material[],
  opts: { cast?: boolean; rotY?: number; rotX?: number; rotZ?: number } = {},
): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat)
  mesh.position.set(x, y, z)
  mesh.rotation.set(opts.rotX ?? 0, opts.rotY ?? 0, opts.rotZ ?? 0)
  mesh.castShadow = opts.cast ?? true
  mesh.receiveShadow = true
  scene.add(mesh)
  return mesh
}

function hillHeight(x: number, z: number) {
  const edge = Math.min(x - HILL.x0, HILL.x1 - x, z - HILL.z0, HILL.z1 - z)
  const t = Math.max(0, Math.min(1, edge / 24))
  const s = t * t * (3 - 2 * t)
  return HILL.h * s + Math.sin(x * 0.07) * Math.cos(z * 0.09) * 1.1 * s
}

const inRect = (x: number, z: number, cx: number, cz: number, w: number, d: number, pad = 0) =>
  Math.abs(x - cx) <= w / 2 + pad && Math.abs(z - cz) <= d / 2 + pad

function inLake(x: number, z: number, pad = 0): boolean {
  // 点在多边形内（射线法），pad 以包围盒近似外扩
  if (!inRect(x, z, 87, -166, 180, 100, pad)) return false
  let inside = false
  for (let i = 0, j = LAKE_PTS.length - 1; i < LAKE_PTS.length; j = i++) {
    const [xi, zi] = LAKE_PTS[i]
    const [xj, zj] = LAKE_PTS[j]
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside
  }
  return inside
}

/** 树木/散布物的禁区：建筑、球场、湖面、运动场、广场。 */
function blocked(x: number, z: number): boolean {
  for (const b of BUILDINGS) for (const w of b.wings) if (inRect(x, z, w.x, w.z, w.w, w.d, 4)) return true
  for (const c of COURTS) if (inRect(x, z, c.x, c.z, c.w, c.d, 3)) return true
  if (inLake(x, z, 8)) return true
  if (inRect(x, z, 268, 328, 120, 214, 4)) return true
  if (inRect(x, z, -275, -159, 120, 214, 4)) return true
  if (inRect(x, z, 80, -70, 76, 82, 2)) return true
  if (inRect(x, z, 80, 54, 82, 52, 2)) return true
  return false
}

// ---------- 立面材质 ----------
const RED_BAND = new Set(['jinggong', 'jingcui', 'jingjin', 'jingyi', 'jinghui', 'jingjian'])
const FLOORS: Record<string, number> = {
  canteen: 3, expert: 11, library: 6, hall: 2, gym: 2, post: 1, waste: 1,
  jingcai: 2, 'south-canteen': 2,
}
const floorsOf = (b: BuildingInfo) =>
  FLOORS[b.id] ?? Math.max(1, Math.round(b.h / 4.16))

const facadeCache = new Map<string, THREE.MeshStandardMaterial>()
function facadeMat(base: string, floors: number, redBand: boolean, faceW: number) {
  const repeat = Math.max(1, Math.round(faceW / 52))
  const key = `${base}|${floors}|${redBand}|${repeat}`
  let m = facadeCache.get(key)
  if (!m) {
    const tex = facadeTexture(base, floors, redBand)
    tex.repeat.x = repeat
    m = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.82, metalness: 0.02 })
    facadeCache.set(key, m)
  }
  return m
}

function facadeBase(b: BuildingInfo): string {
  if (b.id.startsWith('d') || b.id === 'expert') return '#f2f2ee'
  if (RED_BAND.has(b.id)) return '#f4f4f1'
  return b.color
}

/** 六面材质：两侧（宽=d）、屋面、底面、前后（宽=w）。 */
function buildingMats(b: BuildingInfo, w: number, d: number): THREE.Material[] {
  const floors = floorsOf(b)
  const base = facadeBase(b)
  const red = RED_BAND.has(b.id)
  const side = facadeMat(base, floors, red, d)
  const front = facadeMat(base, floors, red, w)
  const roof = std(b.roof ?? '#b4b8b0', 0.95)
  return [side, side, roof, roof, front, front]
}

interface Built {
  scene: THREE.Scene
  pickables: THREE.Object3D[]
  bounds: Map<string, THREE.Box3>
  highlight: THREE.LineSegments
}

function buildScene(): Built {
  seed = 20270102
  const scene = new THREE.Scene()
  scene.background = new THREE.Color('#bfd9e8')
  scene.fog = new THREE.Fog('#c7dde9', 2400, 4200)

  // 光照：半球光 + 暖阳（PCFSoft 阴影）+ 冷补光
  scene.add(new THREE.HemisphereLight('#dceef7', '#8fa583', 0.95))
  const sun = new THREE.DirectionalLight('#fff2dd', 2.3)
  sun.position.set(650, 900, 420)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  sun.shadow.camera.left = -780
  sun.shadow.camera.right = 780
  sun.shadow.camera.top = 780
  sun.shadow.camera.bottom = -780
  sun.shadow.camera.near = 100
  sun.shadow.camera.far = 2600
  sun.shadow.bias = -0.0002
  sun.shadow.normalBias = 1.2
  scene.add(sun)
  const fill = new THREE.DirectionalLight('#cfe2f2', 0.45)
  fill.position.set(-600, 400, -500)
  scene.add(fill)

  const pickables: THREE.Object3D[] = []
  const bounds = new Map<string, THREE.Box3>()
  const pick = (obj: THREE.Object3D, info: BuildingInfo) => {
    obj.userData.building = info
    pickables.push(obj)
  }

  // ---------- 地面 ----------
  flat(scene, 0, 30, 5200, 5200, '#a7ba9c', -0.6)
  flat(scene, 10, -240, 730, 440, '#a9c093', 0.06)
  flat(scene, 25, 265, 700, 485, '#a9c093', 0.06)
  flat(scene, -160, 290, 340, 460, '#9dbb84', 0.1) // 南区西预留
  // 校区边界线
  const boundaryMat = new THREE.LineBasicMaterial({ color: '#6d7f63', transparent: true, opacity: 0.8 })
  for (const [cx, cz, w, d] of [[10, -240, 730, 440], [25, 265, 700, 485]] as const) {
    const pts = [
      new THREE.Vector3(cx - w / 2, 0.7, cz - d / 2), new THREE.Vector3(cx + w / 2, 0.7, cz - d / 2),
      new THREE.Vector3(cx + w / 2, 0.7, cz + d / 2), new THREE.Vector3(cx - w / 2, 0.7, cz + d / 2),
    ]
    scene.add(new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(pts), boundaryMat))
  }

  // ---------- 道路 ----------
  const curbGeos: THREE.BufferGeometry[] = []
  const roadGeos = new Map<string, THREE.BufferGeometry[]>()
  const dashGeos: THREE.BufferGeometry[] = []
  const medianGeos: THREE.BufferGeometry[] = []
  const pushRoad = (color: string, g: THREE.BufferGeometry) => {
    const arr = roadGeos.get(color) ?? []
    arr.push(g)
    roadGeos.set(color, arr)
  }
  const dashLine = (
    x1: number, z1: number, x2: number, z2: number,
    offset: number, len: number, period: number, w: number, y: number,
  ) => {
    const dx = x2 - x1, dz = z2 - z1
    const total = Math.hypot(dx, dz)
    const phi = Math.atan2(dz, dx)
    const nx = -Math.sin(phi), nz = Math.cos(phi)
    for (let s = period / 2; s + len / 2 < total; s += period) {
      const cx = x1 + (dx * s) / total + nx * offset
      const cz = z1 + (dz * s) / total + nz * offset
      dashGeos.push(flatGeo(cx, cz, len, w, y, phi))
    }
  }

  for (const r of ROADS) {
    const y = r.y ?? 0.44
    const municipal = r.w >= 34
    const campusMain = r.color === '#5d6468'
    for (let i = 0; i < r.pts.length - 1; i++) {
      const [x1, z1] = r.pts[i]
      const [x2, z2] = r.pts[i + 1]
      const len = Math.hypot(x2 - x1, z2 - z1)
      const phi = Math.atan2(z2 - z1, x2 - x1)
      const mx = (x1 + x2) / 2, mz = (z1 + z2) / 2
      curbGeos.push(flatGeo(mx, mz, len + r.w * 0.6, r.w + 2.4, y - 0.05, phi))
      pushRoad(r.color, flatGeo(mx, mz, len + r.w * 0.6, r.w, y, phi))
      if (municipal) {
        // 中央绿化分隔带（高泗路在校门 x≈80 处断开）
        const isGaosi = z1 === 0 && z2 === 0
        const spans: [number, number][] = isGaosi ? [[-420, 58], [102, 760]] : [[0, len]]
        for (const [a, b] of spans) {
          const t0 = isGaosi ? (a - x1) / (x2 - x1) : a / len
          const t1 = isGaosi ? (b - x1) / (x2 - x1) : b / len
          const cx = x1 + (x2 - x1) * ((t0 + t1) / 2)
          const cz = z1 + (z2 - z1) * ((t0 + t1) / 2)
          medianGeos.push(flatGeo(cx, cz, Math.abs(b - a), 3.2, y + 0.06, phi))
        }
        dashLine(x1, z1, x2, z2, r.w * 0.22, 9, 35, 1.1, y + 0.04)
        dashLine(x1, z1, x2, z2, -r.w * 0.22, 9, 35, 1.1, y + 0.04)
      } else if (campusMain && r.w >= 10) {
        dashLine(x1, z1, x2, z2, 0, 6, 21, 0.9, y + 0.04)
      }
    }
    // 拐点圆形衔接盘
    for (const [x, z] of r.pts) {
      const curb = new THREE.CircleGeometry(r.w / 2 + 1.2, 24)
      curb.rotateX(-Math.PI / 2); curb.translate(x, y - 0.05, z)
      curbGeos.push(curb)
      const disc = new THREE.CircleGeometry(r.w / 2, 24)
      disc.rotateX(-Math.PI / 2); disc.translate(x, y, z)
      pushRoad(r.color, disc)
    }
  }
  addMesh(scene, mergeGeos(curbGeos), std('#c9cdc0', 1))
  for (const [color, geos] of roadGeos) addMesh(scene, mergeGeos(geos), std(color, 1))
  addMesh(scene, mergeGeos(medianGeos), std('#7fae6d', 1))
  // 高泗路校门斑马线 6 条
  for (let i = 0; i < 6; i++) {
    dashGeos.push(flatGeo(68 + i * 4.8, 0, 2.2, 36, 0.5))
  }
  addMesh(scene, mergeGeos(dashGeos), std('#f2f2ea', 1))

  // 停车带（南区东路西侧）+ 白车位线
  flat(scene, 331, 442, 11, 84, '#7a7f82', 0.42)
  const stallGeos: THREE.BufferGeometry[] = []
  for (let z = 404; z <= 480; z += 6.5) stallGeos.push(flatGeo(331, z, 10, 0.5, 0.48))
  addMesh(scene, mergeGeos(stallGeos), std('#f2f2ea', 1))

  // ---------- 善德湖 ----------
  const lakeShape = (scale: number) => {
    const s = new THREE.Shape()
    LAKE_PTS.forEach(([x, z], i) => {
      const px = 87 + (x - 87) * scale
      const pz = -166 + (z + 166) * scale
      if (i === 0) s.moveTo(px, -pz)
      else s.lineTo(px, -pz)
    })
    s.closePath()
    return s
  }
  const shore = addMesh(
    scene, new THREE.ShapeGeometry(lakeShape(1.14), 24), std('#8fb573', 1),
  )
  shore.rotation.x = -Math.PI / 2
  shore.position.y = 0.3
  const lake = addMesh(
    scene, new THREE.ShapeGeometry(lakeShape(1), 24),
    new THREE.MeshStandardMaterial({ color: '#5e9db8', roughness: 0.25, metalness: 0.1 }),
  )
  lake.rotation.x = -Math.PI / 2
  lake.position.y = 0.54
  pick(lake, SPECIAL_INFO.lake)
  bounds.set('lake', new THREE.Box3(
    new THREE.Vector3(4, 0, -222), new THREE.Vector3(170, 2, -121),
  ))
  // 环湖步道（宽 5 成环）：内外两圈多边形条带
  {
    const outer = LAKE_PTS.map(([x, z]) => [87 + (x - 87) * 1.17, -166 + (z + 166) * 1.2] as const)
    const inner = LAKE_PTS.map(([x, z]) => [87 + (x - 87) * 1.1, -166 + (z + 166) * 1.13] as const)
    const pos: number[] = []
    const idx: number[] = []
    outer.forEach(([x, z], i) => { pos.push(x, 0.46, z); pos.push(inner[i][0], 0.46, inner[i][1]) })
    for (let i = 0; i < outer.length; i++) {
      const a = i * 2, b = ((i + 1) % outer.length) * 2
      idx.push(a, b, a + 1, b, b + 1, a + 1)
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    g.setIndex(idx)
    g.computeVertexNormals()
    addMesh(scene, g, new THREE.MeshStandardMaterial({
      color: '#d8d2c0', roughness: 1, side: THREE.DoubleSide,
    }))
  }
  const islet = addMesh(scene, new THREE.CircleGeometry(9, 24), std('#8fb573', 1))
  islet.geometry.rotateX(-Math.PI / 2)
  islet.position.set(140, 0.62, -178)
  flat(scene, 80, -116, 38, 11, '#d9d5c9', 0.58) // 南岸平台
  // 图书馆西环岛小丘
  const mound = new THREE.Mesh(new THREE.SphereGeometry(9, 24, 12), std('#8fb573', 1))
  mound.scale.y = 0.32
  mound.position.set(26, 0.2, -258)
  mound.castShadow = true
  mound.receiveShadow = true
  scene.add(mound)

  // ---------- 院士山 ----------
  const NX = 30, NZ = 25, hPos: number[] = [], hIdx: number[] = []
  for (let j = 0; j <= NZ; j++) for (let i = 0; i <= NX; i++) {
    const x = HILL.x0 + ((HILL.x1 - HILL.x0) * i) / NX
    const z = HILL.z0 + ((HILL.z1 - HILL.z0) * j) / NZ
    hPos.push(x, Math.max(0.12, hillHeight(x, z)), z)
  }
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
    const a = j * (NX + 1) + i, b = a + 1, c = a + NX + 1, d = c + 1
    hIdx.push(a, c, b, b, c, d)
  }
  const hillGeo = new THREE.BufferGeometry()
  hillGeo.setAttribute('position', new THREE.Float32BufferAttribute(hPos, 3))
  hillGeo.setIndex(hIdx)
  hillGeo.computeVertexNormals()
  const hill = addMesh(
    scene, hillGeo,
    new THREE.MeshStandardMaterial({ color: '#7fae6d', roughness: 1, flatShading: true }),
    { cast: true },
  )
  pick(hill, SPECIAL_INFO.hill)
  bounds.set('hill', new THREE.Box3(
    new THREE.Vector3(HILL.x0, 0, HILL.z0), new THREE.Vector3(HILL.x1, 20, HILL.z1),
  ))
  // 3 圈等高线（圆角矩形环，贴山高）
  for (const inset of [6, 12, 18]) {
    const x0 = HILL.x0 + inset, x1 = HILL.x1 - inset
    const z0 = HILL.z0 + inset, z1 = HILL.z1 - inset
    const r = 14
    const pts: THREE.Vector3[] = []
    const corners: [number, number, number][] = [
      [x1 - r, z0 + r, -Math.PI / 2], [x1 - r, z1 - r, 0],
      [x0 + r, z1 - r, Math.PI / 2], [x0 + r, z0 + r, Math.PI],
    ]
    for (const [cx, cz, a0] of corners) {
      for (let i = 0; i <= 8; i++) {
        const a = a0 + (i / 8) * (Math.PI / 2)
        const x = cx + Math.cos(a) * r
        const z = cz + Math.sin(a) * r
        pts.push(new THREE.Vector3(x, hillHeight(x, z) + 0.45, z))
      }
    }
    scene.add(new THREE.LineLoop(
      new THREE.BufferGeometry().setFromPoints(pts),
      new THREE.LineBasicMaterial({ color: '#5d8a4e' }),
    ))
  }
  // 4 条登山步道（宽 4.2 米色贴坡条带）
  const trail = (x1: number, z1: number, x2: number, z2: number) => {
    const steps = 16
    const dx = x2 - x1, dz = z2 - z1
    const len = Math.hypot(dx, dz)
    const nx = (-dz / len) * 2.1, nz = (dx / len) * 2.1
    const pos: number[] = []
    const idx: number[] = []
    for (let i = 0; i <= steps; i++) {
      const x = x1 + (dx * i) / steps
      const z = z1 + (dz * i) / steps
      pos.push(x + nx, hillHeight(x + nx, z + nz) + 0.35, z + nz)
      pos.push(x - nx, hillHeight(x - nx, z - nz) + 0.35, z - nz)
      if (i < steps) {
        const a = i * 2
        idx.push(a, a + 2, a + 1, a + 2, a + 3, a + 1)
      }
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    g.setIndex(idx)
    g.computeVertexNormals()
    addMesh(scene, g, std('#d8d2c0', 1))
  }
  trail(118, -318, 118, -362)
  trail(118, -422, 118, -378)
  trail(56, -370, 100, -370)
  trail(180, -370, 136, -370)
  // 山顶观景台
  const summitY = hillHeight(118, -370)
  const summit = new THREE.Mesh(
    new THREE.CylinderGeometry(7, 9, 3.2, 28), std('#d9d5c9', 0.95),
  )
  summit.position.set(118, summitY + 1.2, -370)
  summit.castShadow = true
  summit.receiveShadow = true
  scene.add(summit)

  // ---------- 广场铺装（网格贴图 repeat 6） ----------
  const plazaTex = plazaTexture()
  plazaTex.repeat.set(6, 6)
  const plazaMat = new THREE.MeshStandardMaterial({ map: plazaTex, roughness: 1 })
  addMesh(scene, flatGeo(80, -70, 70, 76, 0.5), plazaMat)
  addMesh(scene, flatGeo(80, 54, 76, 46, 0.5), plazaMat)

  // ---------- 运动场 ----------
  // 南田径场胶囊：基座 + 跑道 + 内场 + 分道线 + 足球线 + 看台
  const capsule = (cx: number, cz: number, w: number, len: number, y: number, color: string) => {
    const straight = len - w
    const geos = [flatGeo(cx, cz, w, straight, y)]
    for (const dz of [-straight / 2, straight / 2]) {
      const c = new THREE.CircleGeometry(w / 2, 36)
      c.rotateX(-Math.PI / 2)
      c.translate(cx, y, cz + dz)
      geos.push(c)
    }
    return addMesh(scene, mergeGeos(geos), std(color, 1))
  }
  {
    const baseGeos: THREE.BufferGeometry[] = []
    const baseBox = new THREE.BoxGeometry(112, 3.2, 94)
    baseBox.translate(268, 1.6, 328)
    baseGeos.push(baseBox)
    for (const dz of [-47, 47]) {
      const c = new THREE.CylinderGeometry(56, 56, 3.2, 36)
      c.translate(268, 1.6, 328 + dz)
      baseGeos.push(c)
    }
    const base = addMesh(scene, mergeGeos(baseGeos), std('#b9beb9', 1), { cast: true })
    pick(base, SPECIAL_INFO['south-track'])
    bounds.set('south-track', new THREE.Box3(
      new THREE.Vector3(212, 0, 225), new THREE.Vector3(324, 5, 431),
    ))
  }
  capsule(268, 328, 96, 192, 3.28, '#b45a41')
  flat(scene, 268, 328, 66, 104, '#5f9e52', 3.42)
  // 3 条白分道线（胶囊轮廓条带）
  for (const w of [78, 86, 94]) {
    const straight = 192 - 96
    const pts: [number, number][] = []
    for (let i = 0; i <= 24; i++) {
      const a = (i / 24) * Math.PI
      pts.push([268 + Math.cos(a) * (w / 2), 328 + straight / 2 + Math.sin(a) * (w / 2)])
    }
    for (let i = 0; i <= 24; i++) {
      const a = Math.PI + (i / 24) * Math.PI
      pts.push([268 + Math.cos(a) * (w / 2), 328 - straight / 2 + Math.sin(a) * (w / 2)])
    }
    const linePts = pts.map(([x, z]) => new THREE.Vector3(x, 3.46, z))
    scene.add(new THREE.LineLoop(
      new THREE.BufferGeometry().setFromPoints(linePts),
      new THREE.LineBasicMaterial({ color: '#f2f2ea' }),
    ))
  }
  // 足球场白线
  const pitchGeos: THREE.BufferGeometry[] = [
    flatGeo(268, 328 - 50, 62, 0.6, 3.48), flatGeo(268, 328 + 50, 62, 0.6, 3.48),
    flatGeo(268 - 31, 328, 0.6, 100, 3.48), flatGeo(268 + 31, 328, 0.6, 100, 3.48),
    flatGeo(268, 328, 62, 0.6, 3.48),
    flatGeo(268, 328 - 38, 30, 0.6, 3.48), flatGeo(268 - 15, 328 - 44, 0.6, 12, 3.48),
    flatGeo(268 + 15, 328 - 44, 0.6, 12, 3.48),
    flatGeo(268, 328 + 38, 30, 0.6, 3.48), flatGeo(268 - 15, 328 + 44, 0.6, 12, 3.48),
    flatGeo(268 + 15, 328 + 44, 0.6, 12, 3.48),
  ]
  const centerCircle = new THREE.RingGeometry(8.6, 9.2, 36)
  centerCircle.rotateX(-Math.PI / 2)
  centerCircle.translate(268, 3.48, 328)
  pitchGeos.push(centerCircle)
  addMesh(scene, mergeGeos(pitchGeos), std('#f2f2ea', 1))
  // 看台 4 级阶梯（东侧）
  for (let i = 0; i < 4; i++) {
    box(scene, 327 + i * 3, 1 + i * 1.1, 328, 3, 2 + i * 2.2, 100, std('#c9cdc0', 1))
  }
  // 北田径场（规划）：半透明胶囊 + 虚线轮廓
  {
    const plannedMat = new THREE.MeshStandardMaterial({
      color: '#8fc0d8', transparent: true, opacity: 0.26, depthWrite: false, roughness: 1,
    })
    const straight = 206 - 112
    const geos = [flatGeo(-275, -159, 112, straight, 0.34)]
    for (const dz of [-straight / 2, straight / 2]) {
      const c = new THREE.CircleGeometry(56, 36)
      c.rotateX(-Math.PI / 2)
      c.translate(-275, 0.34, -159 + dz)
      geos.push(c)
    }
    const mesh = addMesh(scene, mergeGeos(geos), plannedMat)
    pick(mesh, SPECIAL_INFO['north-track'])
    bounds.set('north-track', new THREE.Box3(
      new THREE.Vector3(-331, 0, -262), new THREE.Vector3(-219, 3, -56),
    ))
    const pts: THREE.Vector3[] = []
    for (let i = 0; i <= 28; i++) {
      const a = (i / 28) * Math.PI
      pts.push(new THREE.Vector3(-275 + Math.cos(a) * 56, 0.8, -159 + straight / 2 + Math.sin(a) * 56))
    }
    for (let i = 0; i <= 28; i++) {
      const a = Math.PI + (i / 28) * Math.PI
      pts.push(new THREE.Vector3(-275 + Math.cos(a) * 56, 0.8, -159 - straight / 2 + Math.sin(a) * 56))
    }
    const outline = new THREE.LineLoop(
      new THREE.BufferGeometry().setFromPoints(pts),
      new THREE.LineDashedMaterial({
        color: '#3f7592', dashSize: 4, gapSize: 3, transparent: true, opacity: 0.95,
      }),
    )
    outline.computeLineDistances()
    scene.add(outline)
  }

  // 球场（贴图白线）+ 东北篮球场灰面与分类箱
  flat(scene, 262, -382, 132, 46, '#8a8d84', 0.3)
  COURTS.forEach((c, i) => {
    flat(scene, c.x, c.z, c.w + 2.4, c.d + 2.4, '#c9cdc0', 0.38)
    const kind = c.color === '#3f8a7d' ? 'badminton' : c.color === '#4d8a5a' ? 'tennis' : 'basketball'
    const mat = new THREE.MeshStandardMaterial({ map: courtTexture(c.color, kind), roughness: 1 })
    const mesh = addMesh(scene, flatGeo(c.x, c.z, c.w, c.d, 0.44), mat)
    pick(mesh, {
      id: `court-${i}`, name: c.name, meta: '室外球场', desc: '校园室外运动场地。',
      h: 1, color: c.color, wings: [],
    })
    bounds.set(`court-${i}`, new THREE.Box3(
      new THREE.Vector3(c.x - c.w / 2, 0, c.z - c.d / 2),
      new THREE.Vector3(c.x + c.w / 2, 2, c.z + c.d / 2),
    ))
  })
  const binColors = ['#3f8a4d', '#7a7f82', '#2e7d8c', '#8a5a3b']
  for (let i = 0; i < 7; i++) {
    box(scene, 222 + i * 13, 1.3, -362, 2.4, 2.6, 2.4, std(binColors[i % 4], 0.9))
  }

  // ---------- 建筑 ----------
  const plannedMat = new THREE.MeshStandardMaterial({
    color: '#8fc0d8', transparent: true, opacity: 0.26, depthWrite: false, roughness: 1,
  })
  const plannedEdgeMat = new THREE.LineDashedMaterial({
    color: '#3f7592', dashSize: 4, gapSize: 3, transparent: true, opacity: 0.95,
  })
  const stoneMat = std('#9a968c', 0.95)
  const glassMat = new THREE.MeshStandardMaterial({
    color: '#4d7186', roughness: 0.2, metalness: 0.3,
  })

  const wingBounds = (b: BuildingInfo) => {
    const box3 = new THREE.Box3()
    for (const w of b.wings) {
      box3.expandByPoint(new THREE.Vector3(w.x - w.w / 2, 0, w.z - w.d / 2))
      box3.expandByPoint(new THREE.Vector3(w.x + w.w / 2, b.h, w.z + w.d / 2))
    }
    return box3
  }

  /** 南入口：玻璃门 + 雨棚 + 台阶（单体建筑）。 */
  const entrance = (cx: number, southZ: number, w: number) => {
    const doorW = Math.min(16, 0.24 * w)
    box(scene, cx, 2.6, southZ + 0.3, doorW, 5.2, 0.6, glassMat)
    box(scene, cx, 5.6, southZ + 2.2, doorW + 4, 0.5, 4.4, std('#8f948e', 0.9))
    box(scene, cx, 0.35, southZ + 2.6, doorW + 2, 0.7, 5.2, stoneMat)
    box(scene, cx, 0.9, southZ + 1.4, doorW + 1, 0.5, 2.8, stoneMat)
  }

  for (const b of BUILDINGS) {
    bounds.set(b.id, wingBounds(b))
    if (b.planned) {
      for (const w of b.wings) {
        const mesh = box(scene, w.x, b.h / 2, w.z, w.w, b.h, w.d, plannedMat, { cast: false })
        mesh.receiveShadow = false
        pick(mesh, b)
        const edges = new THREE.LineSegments(
          new THREE.EdgesGeometry(new THREE.BoxGeometry(w.w, b.h, w.d)), plannedEdgeMat,
        )
        edges.position.set(w.x, b.h / 2, w.z)
        edges.computeLineDistances()
        scene.add(edges)
      }
      continue
    }
    if (b.id === 'library' || b.id === 'hall' || b.id === 'gym') continue // 特殊体量在下面

    const isCourt = b.wings.length >= 3
    const bb = wingBounds(b)
    const bw = bb.max.x - bb.min.x
    const bd = bb.max.z - bb.min.z
    const bcx = (bb.min.x + bb.max.x) / 2
    const bcz = (bb.min.z + bb.max.z) / 2

    if (isCourt) {
      // 整体石材基座 + 内庭院绿地
      box(scene, bcx, 1.1, bcz, bw + 2.4, 2.2, bd + 2.4, stoneMat)
      const t = Math.min(...b.wings.map((w) => Math.min(w.w, w.d)))
      flat(scene, bcx, bcz, Math.max(4, bw - t * 2), Math.max(4, bd - t * 2), '#93b57e', 0.55)
      if (b.id === 'jingjin') {
        // 庭院十字铺装
        flat(scene, bcx, bcz, bw - t * 2, 5, '#d8d2c0', 0.62)
        flat(scene, bcx, bcz, 5, bd - t * 2, '#d8d2c0', 0.62)
      }
    }

    for (const w of b.wings) {
      const mesh = box(scene, w.x, b.h / 2, w.z, w.w, b.h, w.d, buildingMats(b, w.w, w.d))
      pick(mesh, b)
      // 檐口
      box(
        scene, w.x, b.h + 0.55, w.z, w.w + 1.6, 1.1, w.d + 1.6,
        std(isCourt ? '#d8d2c2' : '#d8dad4', 0.95),
      )
      if (!isCourt) {
        box(scene, w.x, 1.1, w.z, w.w + 2.4, 2.2, w.d + 2.4, stoneMat) // 石材基座
        if (b.h >= 8) {
          // 屋顶设备间（偏左）+ 南入口（小房子不做）
          box(
            scene, w.x - w.w * 0.22, b.h + 1.1 + 1.2, w.z,
            w.w * 0.34, 2.4, w.d * 0.3, std('#b9bcb4', 0.95),
          )
          entrance(w.x, w.z + w.d / 2, w.w)
        }
      }
    }

    if (b.id === 'jingjian') {
      // 南翼整面红端墙 + 玻璃入口
      const south = b.wings.reduce((a, w) => (w.z > a.z ? w : a), b.wings[0])
      box(scene, south.x, b.h / 2, south.z + south.d / 2 + 0.25, south.w, b.h, 0.5, std('#a63a2c', 0.85))
      entrance(south.x, south.z + south.d / 2 + 0.5, south.w)
    }
    if (isCourt && b.id !== 'jingjian') {
      // 围合楼南翼入口（无雨棚设备间，仅玻璃门+台阶）
      const south = b.wings.reduce((a, w) => (w.z > a.z ? w : a), b.wings[0])
      const doorW = Math.min(16, 0.24 * south.w)
      box(scene, south.x, 2.6, south.z + south.d / 2 + 0.3, doorW, 5.2, 0.6, glassMat)
      box(scene, south.x, 0.35, south.z + south.d / 2 + 2.2, doorW + 2, 0.7, 4.4, stoneMat)
    }
  }

  // ---------- 图书馆 ----------
  {
    const b = BUILDINGS.find((x) => x.id === 'library') as BuildingInfo
    const w = b.wings[0]
    const brick = brickTexture()
    brick.repeat.x = Math.max(1, Math.round(w.w / 52))
    const brickSide = brick.clone()
    brickSide.repeat.x = Math.max(1, Math.round(w.d / 52))
    brickSide.needsUpdate = true
    const brickMat = new THREE.MeshStandardMaterial({ map: brick, roughness: 0.9 })
    const brickSideMat = new THREE.MeshStandardMaterial({ map: brickSide, roughness: 0.9 })
    const roofMat = std('#8fa5ae', 0.9)
    const main = box(scene, w.x, b.h / 2, w.z, w.w, b.h, w.d,
      [brickSideMat, brickSideMat, roofMat, roofMat, brickMat, brickMat])
    pick(main, b)
    box(scene, w.x, 2.5, w.z, 104, 5, 90, std('#4a4d4f', 0.95)) // 深基座
    // 西/南玻璃幕墙 40×26 + 竖框
    const curtain = (cx: number, cz: number, rotY: number) => {
      const g = box(scene, cx, 17, cz, 40, 26, 0.7, glassMat, { rotY })
      g.castShadow = false
      for (let i = -3; i <= 3; i++) {
        const off = i * 5.7
        const mx = rotY === 0 ? cx + off : cx
        const mz = rotY === 0 ? cz : cz + off
        box(scene, mx, 17, mz, rotY === 0 ? 0.5 : 0.9, 26, rotY === 0 ? 0.9 : 0.5,
          std('#d8dad4', 0.8), { cast: false })
      }
    }
    curtain(w.x - w.w / 2 - 0.4, w.z, Math.PI / 2)
    curtain(w.x, w.z + w.d / 2 + 0.4, 0)
    box(scene, w.x, b.h - 1, w.z, 96, 2, 82, std('#6d7d84', 0.9)) // 檐下深带
    box(scene, w.x, b.h + 1.6, w.z, 102, 3.2, 88, std('#8fa5ae', 0.85)) // 浅灰蓝挑檐
    box(scene, w.x, b.h + 4.3, w.z, 46, 2.2, 46,
      new THREE.MeshStandardMaterial({ color: '#7fa8ba', roughness: 0.25, metalness: 0.2 }))
    // 采光顶白网格 6×6
    const gridGeos: THREE.BufferGeometry[] = []
    for (let i = 0; i <= 6; i++) {
      const off = -23 + i * (46 / 6)
      gridGeos.push(flatGeo(w.x + off, w.z, 0.7, 46, b.h + 5.45))
      gridGeos.push(flatGeo(w.x, w.z + off, 46, 0.7, b.h + 5.45))
    }
    addMesh(scene, mergeGeos(gridGeos), std('#f2f2ea', 0.8))
    entrance(w.x, w.z + w.d / 2 + 0.8, w.w)
  }

  // ---------- 会堂（椭圆体量） ----------
  {
    const b = BUILDINGS.find((x) => x.id === 'hall') as BuildingInfo
    const w = b.wings[0]
    const rot = -0.5
    const stretch = 1.38
    const side = facadeMat('#eef0ec', 2, false, 160)
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(39, 39, 15, 48),
      [side, std('#b4b8b0', 0.95), std('#b4b8b0', 0.95)],
    )
    body.scale.x = stretch
    body.rotation.y = rot
    body.position.set(w.x, 7.5, w.z)
    body.castShadow = true
    body.receiveShadow = true
    scene.add(body)
    pick(body, b)
    const base = new THREE.Mesh(new THREE.CylinderGeometry(40, 40, 2.2, 48), stoneMat)
    base.scale.x = stretch
    base.rotation.y = rot
    base.position.set(w.x, 1.1, w.z)
    base.castShadow = true
    base.receiveShadow = true
    scene.add(base)
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(40.5, 40.5, 1.2, 48), std('#d8dad4', 0.95))
    ring.scale.x = stretch
    ring.rotation.y = rot
    ring.position.set(w.x, 15.6, w.z)
    ring.castShadow = true
    scene.add(ring)
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(32.5, 40, 16, 0, Math.PI * 2, 0, Math.PI / 2),
      std('#565d61', 0.7, 0.15),
    )
    dome.scale.set(stretch, 4.5 / 32.5, 1)
    dome.rotation.y = rot
    dome.position.set(w.x, 16.2, w.z)
    dome.castShadow = true
    scene.add(dome)
    // 弧形玻璃带（南向）
    const band = new THREE.Mesh(
      new THREE.CylinderGeometry(39.5, 39.5, 6, 48, 1, true, Math.PI * 0.15, Math.PI * 0.7),
      new THREE.MeshStandardMaterial({
        color: '#4d7186', roughness: 0.2, metalness: 0.3,
        transparent: true, opacity: 0.92, side: THREE.DoubleSide,
      }),
    )
    band.scale.x = stretch
    band.rotation.y = rot
    band.position.set(w.x, 5, w.z)
    scene.add(band)
    entrance(w.x, w.z + 38, 60)
  }

  // ---------- 体育馆（两体量 + 外挑屋面平板微倾） ----------
  {
    const b = BUILDINGS.find((x) => x.id === 'gym') as BuildingInfo
    for (const w of b.wings) {
      const mesh = box(scene, w.x, b.h / 2, w.z, w.w, b.h, w.d, buildingMats(b, w.w, w.d))
      pick(mesh, b)
      box(scene, w.x, 1.1, w.z, w.w + 2.4, 2.2, w.d + 2.4, stoneMat)
      box(scene, w.x, b.h + 1, w.z, w.w + 7, 1.4, w.d + 7, std('#c3c9cc', 0.85), { rotZ: 0.035 })
    }
    const south = b.wings[1]
    entrance(south.x, south.z + south.d / 2, south.w)
  }

  // ---------- 校门 ×2 + 旗杆 ----------
  {
    const signTex = gateSignTexture()
    const signMat = new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.85 })
    const beamSide = std('#f2f0e9', 0.85)
    for (const [z, id] of [[-24, 'gate-north'], [27, 'gate-south']] as const) {
      for (const dx of [-24, 24]) {
        const house = box(scene, 80 + dx, 3.5, z, 16, 7, 11,
          buildingMats(
            { id: 'post', name: '', meta: '', desc: '', h: 7, color: '#eef0ec', wings: [] }, 16, 11,
          ))
        pick(house, SPECIAL_INFO[id])
        box(scene, 80 + dx, 7.4, z, 17.5, 0.8, 12.5, std('#6d7276', 0.9))
      }
      const beam = box(scene, 80, 9.6, z, 34, 4.2, 2.6,
        [beamSide, beamSide, beamSide, beamSide, signMat, signMat])
      pick(beam, SPECIAL_INFO[id])
      box(scene, 80, 12.3, z, 42, 0.7, 9, std('#c9d4d8', 0.85)) // 顶棚
      for (const dx of [-17, 17]) for (const dz of [-3.4, 3.4]) {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 12.3, 10),
          std('#d7dade', 0.5, 0.4))
        col.position.set(80 + dx, 6.15, z + dz)
        col.castShadow = true
        scene.add(col)
      }
      bounds.set(id, new THREE.Box3(
        new THREE.Vector3(48, 0, z - 7), new THREE.Vector3(112, 13, z + 7),
      ))
    }
    // 旗杆（北门广场）
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 26, 10),
      std('#d7dade', 0.4, 0.6))
    pole.position.set(80, 13, -62)
    pole.castShadow = true
    scene.add(pole)
    const flagBase = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.8, 1.2, 20), stoneMat)
    flagBase.position.set(80, 0.6, -62)
    flagBase.castShadow = true
    flagBase.receiveShadow = true
    scene.add(flagBase)
    const flag = new THREE.Mesh(
      new THREE.PlaneGeometry(7.5, 5),
      new THREE.MeshStandardMaterial({ color: '#c0392b', roughness: 0.9, side: THREE.DoubleSide }),
    )
    flag.position.set(83.9, 23.2, -62)
    flag.rotation.y = 0.35
    flag.castShadow = true
    scene.add(flag)
  }

  // ---------- 天桥 ----------
  {
    const deckMat = std('#9aa4a8', 0.55, 0.35)
    const deck = box(scene, 222, 9.4, 2, 7, 1.1, 118, deckMat)
    pick(deck, SPECIAL_INFO.bridge)
    bounds.set('bridge', new THREE.Box3(
      new THREE.Vector3(218, 0, -57), new THREE.Vector3(226, 15, 61),
    ))
    const railGlass = new THREE.MeshStandardMaterial({
      color: '#a8c8d8', roughness: 0.15, metalness: 0.2,
      transparent: true, opacity: 0.55,
    })
    for (const dx of [-3.4, 3.4]) {
      box(scene, 222 + dx, 10.7, 2, 0.25, 1.6, 118, railGlass, { cast: false })
      box(scene, 222 + dx, 11.6, 2, 0.4, 0.25, 118, std('#d7dade', 0.4, 0.5))
    }
    box(scene, 222, 14.2, 2, 9, 0.5, 118, std('#c9d4d8', 0.85)) // 顶棚
    for (let z = -50; z <= 54; z += 20.8) {
      for (const dx of [-3.6, 3.6]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 4.4, 8),
          std('#d7dade', 0.4, 0.5))
        post.position.set(222 + dx, 12, z)
        scene.add(post)
      }
    }
    for (const z of [-40, 2, 44]) {
      box(scene, 222, 4.5, z, 2.6, 9, 2.6, std('#b9bcb4', 0.95))
    }
    // 北坡道（直下）+ 南坡道（西折，避开体育馆）
    const slope = Math.atan2(9.4, 30)
    box(scene, 222, 4.7, -72, 7, 1, 31.5, deckMat, { rotX: slope })
    box(scene, 222, 9.4, 64, 8, 1.1, 10, deckMat)
    box(scene, 205, 4.7, 66, 35, 1, 7, deckMat, { rotZ: -Math.atan2(9.4, 34) })
  }

  // ---------- 树（InstancedMesh，种子确定性伪随机） ----------
  const treePts: [number, number, number, number][] = [] // x, z, 地面高, 缩放
  const addTree = (x: number, z: number, y = 0, s = 0.8 + rnd() * 0.7) => {
    treePts.push([x, z, y, s])
  }
  // 行道树：沿校内路两侧成排，间距 14–30 抖动
  for (const r of ROADS) {
    if (r.w >= 34) continue
    for (let i = 0; i < r.pts.length - 1; i++) {
      const [x1, z1] = r.pts[i]
      const [x2, z2] = r.pts[i + 1]
      const len = Math.hypot(x2 - x1, z2 - z1)
      const phi = Math.atan2(z2 - z1, x2 - x1)
      const nx = -Math.sin(phi), nz = Math.cos(phi)
      for (let s = 10; s < len - 6; s += 14 + rnd() * 16) {
        for (const side of [-1, 1]) {
          if (rnd() < 0.25) continue
          const off = (r.w / 2 + 3.2) * side
          const x = x1 + Math.cos(phi) * s + nx * off + (rnd() - 0.5) * 3
          const z = z1 + Math.sin(phi) * s + nz * off + (rnd() - 0.5) * 3
          if (!blocked(x, z) && !inRect(x, z, 118, -370, 130, 110)) addTree(x, z)
        }
      }
    }
  }
  // 高泗路两侧
  for (let x = -360; x < 720; x += 22 + rnd() * 8) {
    for (const z of [-27, 27]) {
      const tx = x + (rnd() - 0.5) * 4
      if (!blocked(tx, z) && Math.abs(tx - 80) > 42) addTree(tx, z)
    }
  }
  // 丹溪路绿化带（中央分隔带 + 东侧）
  for (let z = -560; z < 680; z += 24 + rnd() * 8) {
    addTree(-398 + (rnd() - 0.5) * 2, z, 0, 0.7 + rnd() * 0.5)
    const tx = -372 + (rnd() - 0.5) * 3
    if (!blocked(tx, z)) addTree(tx, z)
  }
  // 湖岸一圈
  {
    const cx = 87, cz = -166
    for (let i = 0; i < LAKE_PTS.length; i++) {
      const [x1, z1] = LAKE_PTS[i]
      const [x2, z2] = LAKE_PTS[(i + 1) % LAKE_PTS.length]
      const steps = Math.max(1, Math.round(Math.hypot(x2 - x1, z2 - z1) / 15))
      for (let s = 0; s < steps; s++) {
        const x = x1 + ((x2 - x1) * s) / steps
        const z = z1 + ((z2 - z1) * s) / steps
        const dx = x - cx, dz = z - cz
        const dl = Math.hypot(dx, dz) || 1
        const tx = x + (dx / dl) * (9 + rnd() * 5)
        const tz = z + (dz / dl) * (9 + rnd() * 5)
        if (!blocked(tx, tz)) addTree(tx, tz)
      }
    }
    addTree(136, -182, 0.62, 0.9); addTree(145, -174, 0.62, 0.75); addTree(140, -170, 0.62, 0.65)
  }
  // 院士山约 300 棵随山高
  for (let i = 0; i < 300; i++) {
    const x = HILL.x0 + 3 + rnd() * (HILL.x1 - HILL.x0 - 6)
    const z = HILL.z0 + 3 + rnd() * (HILL.z1 - HILL.z0 - 6)
    if (Math.hypot(x - 118, z + 370) < 13) continue
    addTree(x, z, Math.max(0, hillHeight(x, z) - 0.3), 0.65 + rnd() * 0.6)
  }
  // 南区空地约 160 棵
  {
    let placed = 0
    let guard = 0
    while (placed < 160 && guard++ < 3000) {
      const x = -305 + rnd() * 480
      const z = 80 + rnd() * 425
      if (blocked(x, z)) continue
      addTree(x, z)
      placed++
    }
  }
  // 广场树池
  const pitGeos: THREE.BufferGeometry[] = []
  const plazaTrees = (cx: number, cz: number, w: number, d: number) => {
    const ring: [number, number][] = []
    for (let x = cx - w / 2 + 7; x <= cx + w / 2 - 7; x += 17) {
      ring.push([x, cz - d / 2 + 7]); ring.push([x, cz + d / 2 - 7])
    }
    for (let z = cz - d / 2 + 24; z <= cz + d / 2 - 24; z += 17) {
      ring.push([cx - w / 2 + 7, z]); ring.push([cx + w / 2 - 7, z])
    }
    for (const [x, z] of ring) {
      pitGeos.push(flatGeo(x, z, 3.4, 3.4, 0.58))
      addTree(x, z, 0.5, 0.85 + rnd() * 0.4)
    }
  }
  plazaTrees(80, -70, 70, 76)
  plazaTrees(80, 54, 76, 46)
  addMesh(scene, mergeGeos(pitGeos), std('#8a7a5f', 1))

  const trunk = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.32, 0.45, 4.6, 6), std('#6d5138', 1), treePts.length,
  )
  const canopy = new THREE.InstancedMesh(
    new THREE.IcosahedronGeometry(3.4, 1),
    new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1, flatShading: true }),
    treePts.length,
  )
  canopy.castShadow = true
  const dummy = new THREE.Object3D()
  const color = new THREE.Color()
  treePts.forEach(([x, z, y, s], i) => {
    dummy.position.set(x, y + 2.3 * s, z)
    dummy.scale.set(s, s, s)
    dummy.rotation.set(0, rnd() * Math.PI * 2, 0)
    dummy.updateMatrix()
    trunk.setMatrixAt(i, dummy.matrix)
    dummy.position.y = y + 7.2 * s
    dummy.updateMatrix()
    canopy.setMatrixAt(i, dummy.matrix)
    color.setHSL(0.29 + rnd() * 0.05, 0.46, 0.25 + rnd() * 0.11)
    canopy.setColorAt(i, color)
  })
  trunk.instanceMatrix.needsUpdate = true
  canopy.instanceMatrix.needsUpdate = true
  if (canopy.instanceColor) canopy.instanceColor.needsUpdate = true
  scene.add(trunk, canopy)

  // ---------- 周边城市远景（东/南 46 栋灰蓝方块） ----------
  for (let i = 0; i < 46; i++) {
    const east = i % 2 === 0
    const x = east ? 540 + rnd() * 620 : -420 + rnd() * 1150
    const z = east ? -520 + rnd() * 1150 : 660 + rnd() * 460
    const w = 36 + rnd() * 44
    const d = 36 + rnd() * 44
    const h = 16 + rnd() * 46
    color.setHSL(0.55, 0.14, 0.6 + rnd() * 0.12)
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, d),
      new THREE.MeshStandardMaterial({ color: color.clone(), roughness: 1 }),
    )
    mesh.position.set(x, h / 2 - 0.6, z)
    scene.add(mesh)
  }

  // 选中高亮包围盒（金棕线框，尺寸 +3）
  const highlight = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)),
    new THREE.LineBasicMaterial({ color: '#b8862b' }),
  )
  highlight.visible = false
  scene.add(highlight)

  return { scene, pickables, bounds, highlight }
}

export default function Campus3DScene({
  camRef, autoRotateRef, selected, labelsVisible, onSelect, onAzimuth,
}: {
  camRef: MutableRefObject<CamState>
  autoRotateRef: MutableRefObject<boolean>
  selected: string | null
  labelsVisible: boolean
  onSelect: (b: BuildingInfo) => void
  onAzimuth: (deg: number) => void
}) {
  const selectedRef = useRef(selected)
  const labelsVisibleRef = useRef(labelsVisible)
  const onAzimuthRef = useRef(onAzimuth)
  useEffect(() => { selectedRef.current = selected }, [selected])
  useEffect(() => { labelsVisibleRef.current = labelsVisible }, [labelsVisible])
  useEffect(() => { onAzimuthRef.current = onAzimuth }, [onAzimuth])

  const builtRef = useRef<Built | null>(null)
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null)
  const sizeRef = useRef({ width: 1, height: 1 })
  const touchRef = useRef<{ x: number; y: number; t: number } | null>(null)
  const rafRef = useRef(0)
  const labelRefs = useRef(new Map<string, { setNativeProps: (props: object) => void }>())
  const [shortLabels, setShortLabels] = useState(false)
  const shortRef = useRef(false)

  useEffect(() => () => cancelAnimationFrame(rafRef.current), [])

  const onContextCreate = (gl: ExpoWebGLRenderingContext) => {
    const canvas = {
      width: gl.drawingBufferWidth,
      height: gl.drawingBufferHeight,
      style: {},
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      setAttribute: () => undefined,
    }
    const renderer = new THREE.WebGLRenderer({
      canvas: canvas as unknown as HTMLCanvasElement,
      context: gl as unknown as WebGLRenderingContext,
      antialias: true,
    })
    // drawingBuffer 已是设备像素（pixelRatio 等效 ≤2 的物理分辨率）
    renderer.setPixelRatio(1)
    renderer.setSize(gl.drawingBufferWidth, gl.drawingBufferHeight, false)
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = THREE.PCFSoftShadowMap
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.12
    renderer.outputColorSpace = THREE.SRGBColorSpace

    const built = buildScene()
    builtRef.current = built
    const camera = new THREE.PerspectiveCamera(
      45, gl.drawingBufferWidth / Math.max(gl.drawingBufferHeight, 1), 10, 6000,
    )
    cameraRef.current = camera

    const v = new THREE.Vector3()
    let lastAzimuthSent = 0
    let lastSelected: string | null = null

    const render = () => {
      rafRef.current = requestAnimationFrame(render)
      const c = camRef.current
      if (autoRotateRef.current) {
        // OrbitControls autoRotateSpeed 0.35 等效角速度，触摸即停（页面侧关）
        const ang = (2 * Math.PI * 0.35) / (60 * 60)
        const dx = c.pos[0] - c.target[0]
        const dz = c.pos[2] - c.target[2]
        const cos = Math.cos(ang), sin = Math.sin(ang)
        c.pos[0] = c.target[0] + dx * cos - dz * sin
        c.pos[2] = c.target[2] + dx * sin + dz * cos
      }
      camera.position.set(c.pos[0], c.pos[1], c.pos[2])
      camera.lookAt(c.target[0], c.target[1], c.target[2])
      camera.updateMatrixWorld()

      // 选中高亮包围盒
      if (selectedRef.current !== lastSelected) {
        lastSelected = selectedRef.current
        const bb = lastSelected ? built.bounds.get(lastSelected) : undefined
        if (bb) {
          const size = new THREE.Vector3()
          const center = new THREE.Vector3()
          bb.getSize(size)
          bb.getCenter(center)
          built.highlight.geometry.dispose()
          built.highlight.geometry = new THREE.EdgesGeometry(
            new THREE.BoxGeometry(size.x + 3, size.y + 3, size.z + 3),
          )
          built.highlight.position.copy(center)
          built.highlight.visible = true
        } else {
          built.highlight.visible = false
        }
      }

      renderer.render(built.scene, camera)
      gl.endFrameEXP()

      // 指北针方位角（节流回传页面）
      const now = Date.now()
      if (now - lastAzimuthSent > 120) {
        lastAzimuthSent = now
        const deg = (Math.atan2(c.pos[0] - c.target[0], c.pos[2] - c.target[2]) * 180) / Math.PI
        onAzimuthRef.current(deg)
      }

      // 标签投影：每帧直接写原生视图 transform，不走 setState 重渲染，
      // 旋转/缩放时与建筑投影同帧跟随（beta13 隔帧 setState 明显不跟手）
      {
        const { width, height } = sizeRef.current
        const dist = camera.position.distanceTo(
          v.set(c.target[0], c.target[1], c.target[2]),
        )
        const short = dist > 900
        if (short !== shortRef.current) {
          shortRef.current = short
          setShortLabels(short)
        }
        for (const l of LABELS) {
          const node = labelRefs.current.get(l.id)
          if (!node) continue
          let visible = labelsVisibleRef.current && !(dist > 1050 && !l.major)
          let sx = 0
          let sy = 0
          if (visible) {
            v.set(l.x, l.y, l.z).project(camera)
            sx = ((v.x + 1) / 2) * width
            sy = ((1 - v.y) / 2) * height
            if (v.z > 1 || v.z < -1 || sx < -90 || sx > width + 90 || sy < -40 || sy > height + 40) {
              visible = false
            }
          }
          node.setNativeProps({
            style: {
              opacity: visible ? 1 : 0,
              transform: [{ translateX: sx - 60 }, { translateY: sy - 30 }],
            },
          })
        }
      }
    }
    render()
  }

  const onLayout = (e: LayoutChangeEvent) => {
    sizeRef.current = e.nativeEvent.layout
  }

  const onTouchStart = (e: GestureResponderEvent) => {
    const t = e.nativeEvent
    touchRef.current = { x: t.locationX, y: t.locationY, t: Date.now() }
  }

  const onTouchEnd = (e: GestureResponderEvent) => {
    const start = touchRef.current
    touchRef.current = null
    if (!start || Date.now() - start.t > 350) return
    const t = e.nativeEvent
    if (Math.hypot(t.locationX - start.x, t.locationY - start.y) > 12) return
    const built = builtRef.current
    const camera = cameraRef.current
    if (!built || !camera) return
    const { width, height } = sizeRef.current
    const ndc = new THREE.Vector2((t.locationX / width) * 2 - 1, -(t.locationY / height) * 2 + 1)
    const ray = new THREE.Raycaster()
    ray.setFromCamera(ndc, camera)
    const hit = ray.intersectObjects(built.pickables, false)[0]
    const building = hit?.object.userData.building as BuildingInfo | undefined
    if (building) onSelect(building)
  }

  return (
    <View
      style={styles.root}
      onLayout={onLayout}
      onTouchStart={onTouchStart}
      onTouchEnd={onTouchEnd}
    >
      <GLView style={styles.gl} onContextCreate={onContextCreate} />
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        {LABELS.map((l) => {
          const isSel = selected === l.id
          return (
            <View
              key={l.id}
              ref={(node) => {
                if (node) labelRefs.current.set(l.id, node)
                else labelRefs.current.delete(l.id)
              }}
              style={[styles.labelWrap, { opacity: 0 }]}
            >
              <View
                style={[
                  styles.label,
                  l.major && styles.labelMajor,
                  isSel && styles.labelSelected,
                ]}
              >
                <Text
                  style={[
                    styles.labelText,
                    l.major && styles.labelTextMajor,
                    isSel && styles.labelTextSelected,
                  ]}
                  numberOfLines={1}
                >
                  {shortLabels && l.short ? l.short : l.text}
                </Text>
              </View>
              <View style={[styles.labelStem, isSel && styles.labelStemSelected]} />
            </View>
          )
        })}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  gl: { flex: 1 },
  labelWrap: {
    position: 'absolute',
    left: 0,
    top: 0,
    width: 120,
    alignItems: 'center',
  },
  label: {
    paddingTop: 2,
    paddingBottom: 3,
    paddingHorizontal: 8,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.86)',
    borderWidth: 1,
    borderColor: 'rgba(18,64,80,0.18)',
  },
  labelMajor: { backgroundColor: 'rgba(14,74,92,0.92)', borderColor: 'rgba(14,74,92,0.92)' },
  labelSelected: { backgroundColor: '#b8862b', borderColor: '#b8862b' },
  labelText: { fontSize: 12, fontWeight: '600', color: '#12303c' },
  labelTextMajor: { fontSize: 13, color: '#ffffff' },
  labelTextSelected: { color: '#ffffff' },
  labelStem: {
    width: 1.5,
    height: 9,
    backgroundColor: 'rgba(18,64,80,0.45)',
  },
  labelStemSelected: { backgroundColor: '#b8862b' },
})
