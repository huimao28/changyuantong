/* eslint-disable react/no-unknown-property -- @react-three/fiber intrinsic elements */
import { useLayoutEffect, useMemo, useRef } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber/native'
import * as THREE from 'three'
import { BUILDINGS, COURTS, HILL, LAKE_PTS, ROADS, type BuildingInfo } from './data'

export type CamState = { target: [number, number, number]; dist: number; az: number; pol: number }

function CameraRig({ cam }: { cam: CamState }) {
  const { camera } = useThree()
  useFrame(() => {
    const sp = Math.sin(cam.pol)
    camera.position.set(
      cam.target[0] + cam.dist * sp * Math.sin(cam.az),
      cam.target[1] + cam.dist * Math.cos(cam.pol),
      cam.target[2] + cam.dist * sp * Math.cos(cam.az),
    )
    camera.lookAt(cam.target[0], cam.target[1], cam.target[2])
  })
  return null
}

function Flat({ x, z, w, d, color, y = 0.2, rot = 0 }: { x: number; z: number; w: number; d: number; color: string; y?: number; rot?: number }) {
  return (
    <mesh position={[x, y, z]} rotation={[-Math.PI / 2, 0, rot]} receiveShadow>
      <planeGeometry args={[w, d]} />
      <meshStandardMaterial color={color} roughness={1} polygonOffset polygonOffsetFactor={-2} polygonOffsetUnits={-2} />
    </mesh>
  )
}

function RoadMesh() {
  const segs = useMemo(() => {
    const out: { x: number; z: number; len: number; w: number; rot: number; color: string; y: number }[] = []
    for (const r of ROADS) {
      for (let i = 0; i < r.pts.length - 1; i++) {
        const [x1, z1] = r.pts[i]
        const [x2, z2] = r.pts[i + 1]
        out.push({
          x: (x1 + x2) / 2, z: (z1 + z2) / 2,
          len: Math.hypot(x2 - x1, z2 - z1) + r.w * 0.6, w: r.w,
          rot: -Math.atan2(z2 - z1, x2 - x1), color: r.color, y: r.y ?? 0.44,
        })
      }
    }
    return out
  }, [])
  return (
    <group>
      {segs.map((s, i) => (
        <Flat key={i} x={s.x} z={s.z} w={s.len} d={s.w} color={s.color} y={s.y} rot={s.rot} />
      ))}
    </group>
  )
}

function Lake() {
  const geo = useMemo(() => {
    const shape = new THREE.Shape()
    LAKE_PTS.forEach(([x, z], i) => (i === 0 ? shape.moveTo(x, -z) : shape.lineTo(x, -z)))
    shape.closePath()
    return new THREE.ShapeGeometry(shape, 24)
  }, [])
  return (
    <group>
      <mesh geometry={geo} position={[0, 0.54, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <meshStandardMaterial color="#5e9db8" roughness={0.25} metalness={0.1} polygonOffset polygonOffsetFactor={-3} polygonOffsetUnits={-3} />
      </mesh>
      <mesh position={[140, 0.62, -178]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[9, 24]} />
        <meshStandardMaterial color="#8fb573" roughness={1} />
      </mesh>
    </group>
  )
}

function hillHeight(x: number, z: number) {
  const edge = Math.min(x - HILL.x0, HILL.x1 - x, z - HILL.z0, HILL.z1 - z)
  const t = Math.max(0, Math.min(1, edge / 24))
  const s = t * t * (3 - 2 * t)
  return HILL.h * s + Math.sin(x * 0.07) * Math.cos(z * 0.09) * 1.1 * s
}

function Hill({ onSelect }: { onSelect: (b: BuildingInfo) => void }) {
  const geo = useMemo(() => {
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
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    g.setIndex(idx)
    g.computeVertexNormals()
    return g
  }, [])
  return (
    <mesh
      geometry={geo} castShadow receiveShadow
      onClick={(e) => {
        e.stopPropagation()
        onSelect({ id: 'hill', name: '院士山', meta: '图书馆正北 · 方正绿地山体', desc: '北校区景观山体，山后有东西路，垃圾场/篮球场北侧无路。', h: 18, color: '#7fae6d', wings: [] })
      }}
    >
      <meshStandardMaterial color="#7fae6d" roughness={1} flatShading />
    </mesh>
  )
}

function Buildings({ selected, onSelect }: { selected: string | null; onSelect: (b: BuildingInfo) => void }) {
  return (
    <group>
      {BUILDINGS.map((b) => (
        <group key={b.id}>
          {b.wings.map((w, i) => (
            <group key={i}>
              <mesh
                position={[w.x, b.h / 2, w.z]} castShadow receiveShadow
                onClick={(e) => { e.stopPropagation(); onSelect(b) }}
              >
                <boxGeometry args={[w.w, b.h, w.d]} />
                <meshStandardMaterial
                  color={selected === b.id ? '#f3d9a4' : b.color}
                  roughness={0.9}
                  transparent={!!b.planned}
                  opacity={b.planned ? 0.45 : 1}
                />
              </mesh>
              {!b.planned ? (
                <mesh position={[w.x, b.h + 0.55, w.z]} castShadow>
                  <boxGeometry args={[w.w + 1.6, 1.1, w.d + 1.6]} />
                  <meshStandardMaterial color={b.roof ?? '#b9beb9'} roughness={0.95} />
                </mesh>
              ) : null}
            </group>
          ))}
        </group>
      ))}
      {/* 图书馆采光顶与校门 */}
      <mesh position={[80, 38.2, -258]} castShadow>
        <boxGeometry args={[46, 2.2, 46]} />
        <meshStandardMaterial color="#7fa8ba" roughness={0.25} metalness={0.2} />
      </mesh>
      {[80, 80].map((x, i) => (
        <group key={i} position={[x, 0, i === 0 ? -24 : 27]}>
          {[-24, 24].map((dx) => (
            <mesh key={dx} position={[dx, 3.5, 0]} castShadow>
              <boxGeometry args={[16, 7, 11]} />
              <meshStandardMaterial color="#eef0ec" roughness={0.9} />
            </mesh>
          ))}
          <mesh position={[0, 9.6, 0]} castShadow>
            <boxGeometry args={[34, 4.2, 2.6]} />
            <meshStandardMaterial color="#f2f0e9" roughness={0.85} />
          </mesh>
        </group>
      ))}
      {/* 南北互通天桥 */}
      <mesh position={[222, 9.4, 2]} castShadow>
        <boxGeometry args={[7, 1.1, 118]} />
        <meshStandardMaterial color="#9aa4a8" roughness={0.55} metalness={0.35} />
      </mesh>
    </group>
  )
}

function Trees() {
  const trunk = useRef<THREE.InstancedMesh>(null)
  const canopy = useRef<THREE.InstancedMesh>(null)
  const pts = useMemo(() => {
    let seed = 42
    const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646 }
    const out: [number, number, number][] = []
    for (let i = 0; i < 220; i++) {
      const x = 62 + rnd() * 112, z = -416 + rnd() * 92
      out.push([x, z, Math.max(0, hillHeight(x, z))])
    }
    for (let i = 0; i < 130; i++) out.push([-285 + rnd() * 330, 235 + rnd() * 255, 0])
    for (let x = -330; x < 360; x += 26) { out.push([x, -24, 0]); out.push([x, 24, 0]) }
    for (let z = -420; z < 500; z += 28) out.push([-375, z, 0])
    return out
  }, [])
  useLayoutEffect(() => {
    const dummy = new THREE.Object3D()
    pts.forEach(([x, z, y], i) => {
      const s = 0.8 + ((i * 37) % 10) / 14
      dummy.position.set(x, y + 2.3 * s, z); dummy.scale.set(s, s, s); dummy.rotation.set(0, i, 0)
      dummy.updateMatrix(); trunk.current?.setMatrixAt(i, dummy.matrix)
      dummy.position.y = y + 7.2 * s; dummy.updateMatrix(); canopy.current?.setMatrixAt(i, dummy.matrix)
    })
    if (trunk.current) trunk.current.instanceMatrix.needsUpdate = true
    if (canopy.current) canopy.current.instanceMatrix.needsUpdate = true
  }, [pts])
  return (
    <group>
      <instancedMesh ref={trunk} args={[undefined, undefined, pts.length]}>
        <cylinderGeometry args={[0.32, 0.45, 4.6, 6]} />
        <meshStandardMaterial color="#6d5138" roughness={1} />
      </instancedMesh>
      <instancedMesh ref={canopy} args={[undefined, undefined, pts.length]} castShadow>
        <icosahedronGeometry args={[3.4, 1]} />
        <meshStandardMaterial color="#4e7d3a" roughness={1} flatShading />
      </instancedMesh>
    </group>
  )
}

function Tracks() {
  return (
    <group>
      {/* 南校区运动场 */}
      <Flat x={268} z={328} w={96} d={110} color="#b45a41" y={0.4} />
      {[268].map((x) =>
        [273, 383].map((z) => (
          <mesh key={z} position={[x, 0.4, z]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
            <circleGeometry args={[48, 32]} />
            <meshStandardMaterial color="#b45a41" roughness={1} />
          </mesh>
        )),
      )}
      <Flat x={268} z={328} w={66} d={104} color="#5f9e52" y={0.55} />
      {/* 北校区规划田径场（未建） */}
      <Flat x={-275} z={-159} w={112} d={100} color="#9dbb84" y={0.3} />
      {[-209, -109].map((z) => (
        <mesh key={z} position={[-275, 0.3, z]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <circleGeometry args={[56, 32]} />
          <meshStandardMaterial color="#9dbb84" roughness={1} transparent opacity={0.8} />
        </mesh>
      ))}
      {COURTS.map((c, i) => (
        <Flat key={i} x={c.x} z={c.z} w={c.w} d={c.d} color={c.color} y={0.42} />
      ))}
      <Flat x={262} z={-382} w={132} d={46} color="#8a8d84" y={0.3} />
      <Flat x={80} z={-70} w={70} d={76} color="#d9d5c9" y={0.5} />
      <Flat x={80} z={54} w={76} d={46} color="#d9d5c9" y={0.5} />
    </group>
  )
}

export default function Campus3DScene({
  cam, selected, onSelect,
}: {
  cam: CamState
  selected: string | null
  onSelect: (b: BuildingInfo) => void
}) {
  return (
    <Canvas
      shadows
      camera={{ fov: 45, near: 10, far: 5000, position: [600, 600, 600] }}
      gl={{ antialias: false }}
      onPointerMissed={() => undefined}
    >
      <color attach="background" args={['#cfe4ec']} />
      <fog attach="fog" args={['#cfe4ec', 1600, 3400]} />
      <hemisphereLight args={['#ffffff', '#8fa37a', 0.95]} />
      <directionalLight
        position={[500, 800, 300]} intensity={1.9} castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-camera-left={-700} shadow-camera-right={700}
        shadow-camera-top={700} shadow-camera-bottom={-700}
        shadow-camera-near={10} shadow-camera-far={2400} shadow-normalBias={2}
      />
      <CameraRig cam={cam} />
      <Flat x={0} z={30} w={1700} d={1700} color="#b7c69e" y={0} />
      <Flat x={10} z={-240} w={730} d={440} color="#a9c093" y={0.08} />
      <Flat x={25} z={265} w={700} d={485} color="#a9c093" y={0.08} />
      <RoadMesh />
      <Lake />
      <Hill onSelect={onSelect} />
      <Tracks />
      <Buildings selected={selected} onSelect={onSelect} />
      <Trees />
    </Canvas>
  )
}
