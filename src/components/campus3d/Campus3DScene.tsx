import { GLView, type ExpoWebGLRenderingContext } from 'expo-gl'
import { useEffect, useRef } from 'react'
import { StyleSheet, View, type GestureResponderEvent, type LayoutChangeEvent } from 'react-native'
import * as THREE from 'three'
import { BUILDINGS, COURTS, HILL, LAKE_PTS, ROADS, type BuildingInfo } from './data'

export type CamState = { target: [number, number, number]; dist: number; az: number; pol: number }

// beta9/10 用 @react-three/fiber/native 打开即闪退（expo-asset 补齐后仍闪退，
// dex 里类名被 R8 混淆无法靠字符串判断）。改 expo-gl + three 直接渲染，
// 去掉 fiber/reconciler 这一层，只保留已验证的场景数据与相机手势。

function hillHeight(x: number, z: number) {
  const edge = Math.min(x - HILL.x0, HILL.x1 - x, z - HILL.z0, HILL.z1 - z)
  const t = Math.max(0, Math.min(1, edge / 24))
  const s = t * t * (3 - 2 * t)
  return HILL.h * s + Math.sin(x * 0.07) * Math.cos(z * 0.09) * 1.1 * s
}

function flat(
  scene: THREE.Scene, x: number, z: number, w: number, d: number,
  color: string, y = 0.2, rot = 0, opacity = 1,
) {
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(w, d),
    new THREE.MeshStandardMaterial({
      color, roughness: 1, transparent: opacity < 1, opacity,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    }),
  )
  mesh.position.set(x, y, z)
  mesh.rotation.set(-Math.PI / 2, 0, rot)
  mesh.receiveShadow = true
  scene.add(mesh)
  return mesh
}

function box(
  scene: THREE.Scene, x: number, y: number, z: number,
  w: number, h: number, d: number, color: string,
  opts: { opacity?: number; roughness?: number; metalness?: number } = {},
) {
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(w, h, d),
    new THREE.MeshStandardMaterial({
      color, roughness: opts.roughness ?? 0.9, metalness: opts.metalness ?? 0,
      transparent: (opts.opacity ?? 1) < 1, opacity: opts.opacity ?? 1,
    }),
  )
  mesh.position.set(x, y, z)
  mesh.castShadow = true
  mesh.receiveShadow = true
  scene.add(mesh)
  return mesh
}

interface Built {
  scene: THREE.Scene
  pickables: THREE.Mesh[]
  buildingMats: Map<string, { mats: THREE.MeshStandardMaterial[]; color: string }>
}

function buildScene(): Built {
  const scene = new THREE.Scene()
  scene.background = new THREE.Color('#cfe4ec')
  scene.fog = new THREE.Fog('#cfe4ec', 1600, 3400)
  scene.add(new THREE.HemisphereLight('#ffffff', '#8fa37a', 0.95))
  const sun = new THREE.DirectionalLight('#ffffff', 1.9)
  sun.position.set(500, 800, 300)
  sun.castShadow = true
  sun.shadow.mapSize.set(1024, 1024)
  sun.shadow.camera.left = -700
  sun.shadow.camera.right = 700
  sun.shadow.camera.top = 700
  sun.shadow.camera.bottom = -700
  sun.shadow.camera.near = 10
  sun.shadow.camera.far = 2400
  sun.shadow.normalBias = 2
  scene.add(sun)

  flat(scene, 0, 30, 1700, 1700, '#b7c69e', 0)
  flat(scene, 10, -240, 730, 440, '#a9c093', 0.08)
  flat(scene, 25, 265, 700, 485, '#a9c093', 0.08)

  for (const r of ROADS) {
    for (let i = 0; i < r.pts.length - 1; i++) {
      const [x1, z1] = r.pts[i]
      const [x2, z2] = r.pts[i + 1]
      flat(
        scene, (x1 + x2) / 2, (z1 + z2) / 2,
        Math.hypot(x2 - x1, z2 - z1) + r.w * 0.6, r.w,
        r.color, r.y ?? 0.44, -Math.atan2(z2 - z1, x2 - x1),
      )
    }
  }

  // 善德湖
  const shape = new THREE.Shape()
  LAKE_PTS.forEach(([x, z], i) => (i === 0 ? shape.moveTo(x, -z) : shape.lineTo(x, -z)))
  shape.closePath()
  const lake = new THREE.Mesh(
    new THREE.ShapeGeometry(shape, 24),
    new THREE.MeshStandardMaterial({
      color: '#5e9db8', roughness: 0.25, metalness: 0.1,
      polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
    }),
  )
  lake.position.y = 0.54
  lake.rotation.x = -Math.PI / 2
  lake.receiveShadow = true
  scene.add(lake)
  const islet = new THREE.Mesh(
    new THREE.CircleGeometry(9, 24),
    new THREE.MeshStandardMaterial({ color: '#8fb573', roughness: 1 }),
  )
  islet.position.set(140, 0.62, -178)
  islet.rotation.x = -Math.PI / 2
  scene.add(islet)

  const pickables: THREE.Mesh[] = []

  // 院士山
  const NX = 30, NZ = 25, pos: number[] = [], idx: number[] = []
  for (let j = 0; j <= NZ; j++) for (let i = 0; i <= NX; i++) {
    const x = HILL.x0 + ((HILL.x1 - HILL.x0) * i) / NX
    const z = HILL.z0 + ((HILL.z1 - HILL.z0) * j) / NZ
    pos.push(x, Math.max(0.12, hillHeight(x, z)), z)
  }
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
    const a = j * (NX + 1) + i, b = a + 1, c = a + NX + 1, d = c + 1
    idx.push(a, c, b, b, c, d)
  }
  const hillGeo = new THREE.BufferGeometry()
  hillGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  hillGeo.setIndex(idx)
  hillGeo.computeVertexNormals()
  const hill = new THREE.Mesh(
    hillGeo,
    new THREE.MeshStandardMaterial({ color: '#7fae6d', roughness: 1, flatShading: true }),
  )
  hill.castShadow = true
  hill.receiveShadow = true
  hill.userData.building = {
    id: 'hill', name: '院士山', meta: '图书馆正北 · 方正绿地山体',
    desc: '北校区景观山体，山后有东西路，垃圾场/篮球场北侧无路。',
    h: 18, color: '#7fae6d', wings: [],
  } satisfies BuildingInfo
  scene.add(hill)
  pickables.push(hill)

  // 运动场
  flat(scene, 268, 328, 96, 110, '#b45a41', 0.4)
  for (const z of [273, 383]) {
    const c = new THREE.Mesh(
      new THREE.CircleGeometry(48, 32),
      new THREE.MeshStandardMaterial({ color: '#b45a41', roughness: 1 }),
    )
    c.position.set(268, 0.4, z)
    c.rotation.x = -Math.PI / 2
    c.receiveShadow = true
    scene.add(c)
  }
  flat(scene, 268, 328, 66, 104, '#5f9e52', 0.55)
  flat(scene, -275, -159, 112, 100, '#9dbb84', 0.3)
  for (const z of [-209, -109]) {
    const c = new THREE.Mesh(
      new THREE.CircleGeometry(56, 32),
      new THREE.MeshStandardMaterial({ color: '#9dbb84', roughness: 1, transparent: true, opacity: 0.8 }),
    )
    c.position.set(-275, 0.3, z)
    c.rotation.x = -Math.PI / 2
    c.receiveShadow = true
    scene.add(c)
  }
  for (const c of COURTS) flat(scene, c.x, c.z, c.w, c.d, c.color, 0.42)
  flat(scene, 262, -382, 132, 46, '#8a8d84', 0.3)
  flat(scene, 80, -70, 70, 76, '#d9d5c9', 0.5)
  flat(scene, 80, 54, 76, 46, '#d9d5c9', 0.5)

  // 建筑
  const buildingMats: Built['buildingMats'] = new Map()
  for (const b of BUILDINGS) {
    const mats: THREE.MeshStandardMaterial[] = []
    for (const w of b.wings) {
      const mesh = box(scene, w.x, b.h / 2, w.z, w.w, b.h, w.d, b.color, {
        opacity: b.planned ? 0.45 : 1,
      })
      mesh.userData.building = b
      pickables.push(mesh)
      mats.push(mesh.material as THREE.MeshStandardMaterial)
      if (!b.planned) {
        box(scene, w.x, b.h + 0.55, w.z, w.w + 1.6, 1.1, w.d + 1.6, b.roof ?? '#b9beb9', { roughness: 0.95 })
      }
    }
    buildingMats.set(b.id, { mats, color: b.color })
  }
  box(scene, 80, 38.2, -258, 46, 2.2, 46, '#7fa8ba', { roughness: 0.25, metalness: 0.2 })
  for (const z of [-24, 27]) {
    for (const dx of [-24, 24]) box(scene, 80 + dx, 3.5, z, 16, 7, 11, '#eef0ec')
    box(scene, 80, 9.6, z, 34, 4.2, 2.6, '#f2f0e9', { roughness: 0.85 })
  }
  box(scene, 222, 9.4, 2, 7, 1.1, 118, '#9aa4a8', { roughness: 0.55, metalness: 0.35 })

  // 树（实例化）
  let seed = 42
  const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646 }
  const pts: [number, number, number][] = []
  for (let i = 0; i < 220; i++) {
    const x = 62 + rnd() * 112, z = -416 + rnd() * 92
    pts.push([x, z, Math.max(0, hillHeight(x, z))])
  }
  for (let i = 0; i < 130; i++) pts.push([-285 + rnd() * 330, 235 + rnd() * 255, 0])
  for (let x = -330; x < 360; x += 26) { pts.push([x, -24, 0]); pts.push([x, 24, 0]) }
  for (let z = -420; z < 500; z += 28) pts.push([-375, z, 0])
  const trunk = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.32, 0.45, 4.6, 6),
    new THREE.MeshStandardMaterial({ color: '#6d5138', roughness: 1 }),
    pts.length,
  )
  const canopy = new THREE.InstancedMesh(
    new THREE.IcosahedronGeometry(3.4, 1),
    new THREE.MeshStandardMaterial({ color: '#4e7d3a', roughness: 1, flatShading: true }),
    pts.length,
  )
  canopy.castShadow = true
  const dummy = new THREE.Object3D()
  pts.forEach(([x, z, y], i) => {
    const s = 0.8 + ((i * 37) % 10) / 14
    dummy.position.set(x, y + 2.3 * s, z)
    dummy.scale.set(s, s, s)
    dummy.rotation.set(0, i, 0)
    dummy.updateMatrix()
    trunk.setMatrixAt(i, dummy.matrix)
    dummy.position.y = y + 7.2 * s
    dummy.updateMatrix()
    canopy.setMatrixAt(i, dummy.matrix)
  })
  trunk.instanceMatrix.needsUpdate = true
  canopy.instanceMatrix.needsUpdate = true
  scene.add(trunk, canopy)

  return { scene, pickables, buildingMats }
}

export default function Campus3DScene({
  cam, selected, onSelect,
}: {
  cam: CamState
  selected: string | null
  onSelect: (b: BuildingInfo) => void
}) {
  const camRef = useRef(cam)
  const selectedRef = useRef(selected)
  useEffect(() => { camRef.current = cam }, [cam])
  useEffect(() => { selectedRef.current = selected }, [selected])
  const builtRef = useRef<Built | null>(null)
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null)
  const sizeRef = useRef({ width: 1, height: 1 })
  const touchRef = useRef<{ x: number; y: number; t: number } | null>(null)
  const rafRef = useRef(0)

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
      antialias: false,
    })
    renderer.setPixelRatio(1)
    renderer.setSize(gl.drawingBufferWidth, gl.drawingBufferHeight, false)
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = THREE.PCFShadowMap

    const built = buildScene()
    builtRef.current = built
    const camera = new THREE.PerspectiveCamera(
      45, gl.drawingBufferWidth / Math.max(gl.drawingBufferHeight, 1), 10, 5000,
    )
    cameraRef.current = camera

    const render = () => {
      rafRef.current = requestAnimationFrame(render)
      const c = camRef.current
      const sp = Math.sin(c.pol)
      camera.position.set(
        c.target[0] + c.dist * sp * Math.sin(c.az),
        c.target[1] + c.dist * Math.cos(c.pol),
        c.target[2] + c.dist * sp * Math.cos(c.az),
      )
      camera.lookAt(c.target[0], c.target[1], c.target[2])
      for (const [id, entry] of built.buildingMats) {
        const color = selectedRef.current === id ? '#f3d9a4' : entry.color
        for (const mat of entry.mats) mat.color.set(color)
      }
      renderer.render(built.scene, camera)
      gl.endFrameEXP()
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
    </View>
  )
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  gl: { flex: 1 },
})
