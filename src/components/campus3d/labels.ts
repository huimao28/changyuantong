import { BUILDINGS, COURTS, type BuildingInfo } from './data'

/** 与空间版一致的 7 个视角：相机位置 + 注视点（米，x 向东、z 向南）。 */
export const CAM_VIEWS = [
  { id: 'all', label: '全景', pos: [455, 485, 790], target: [15, 0, 15] },
  { id: 'north', label: '北校区', pos: [430, 440, 190], target: [0, 0, -225] },
  { id: 'south', label: '南校区', pos: [470, 450, 730], target: [60, 0, 275] },
  { id: 'jingjin', label: '精进楼', pos: [95, 165, 85], target: [-85, 8, -92] },
  { id: 'library', label: '图书馆', pos: [285, 140, -60], target: [80, 18, -258] },
  { id: 'lake', label: '善德湖', pos: [295, 130, 20], target: [84, 4, -166] },
  { id: 'track', label: '田径场', pos: [-40, 220, 63], target: [-275, 0, -159] },
] as const
export type CamViewId = (typeof CAM_VIEWS)[number]['id']

export type LabelDef = {
  /** 与选中 id 对应（建筑 id 或特殊地物 id），无对应则不可点选高亮 */
  id: string
  text: string
  short?: string
  major?: boolean
  /** 锚点世界坐标 */
  x: number
  y: number
  z: number
}

const centroid = (id: string) => {
  const b = BUILDINGS.find((x) => x.id === id)
  if (!b) return { x: 0, z: 0, h: 10 }
  let sx = 0, sz = 0, sw = 0
  for (const w of b.wings) {
    const a = w.w * w.d
    sx += w.x * a; sz += w.z * a; sw += a
  }
  return { x: sx / sw, z: sz / sw, h: b.h }
}

const bl = (id: string, text: string, opts: Partial<LabelDef> = {}): LabelDef => {
  const c = centroid(id)
  return { id, text, x: c.x, y: c.h + 9, z: c.z, ...opts }
}

export const LABELS: LabelDef[] = [
  // —— 主要标签（深青底）——
  bl('jinggong', '精工楼 · 智能制造学院', { major: true, short: '智能制造学院' }),
  bl('jingcui', '精粹楼 · 管理/药学院', { major: true, short: '管理/药学院' }),
  bl('jingjin', '精进楼 · 人文艺术学院/教育学院', { major: true, short: '精进楼 · 人文/教育' }),
  bl('jingyi', '精一楼 · 行政办公楼', { major: true, short: '行政办公楼' }),
  bl('jinghui', '精慧楼 · 信息学院', { major: true, short: '信息学院' }),
  bl('jingjian', '精建楼 · 智能建筑学院', { major: true, short: '智能建筑学院' }),
  bl('library', '善卷书院图书馆', { major: true, y: 47 }),
  bl('hall', '会堂 · 音乐馆/艺术馆', { major: true, short: '会堂' }),
  bl('gym', '体育馆', { major: true }),
  bl('jingcai', '精彩楼 · 学生活动中心（规划/未建）', { major: true, short: '学生活动中心（未建）' }),
  bl('south-canteen', '食堂（规划/未建）', { major: true }),
  bl('south-dorm2', '学生公寓 24–27 栋（规划/未建）', { major: true, short: '公寓 24–27 栋（未建）' }),
  { id: 'north-track', text: '北校区田径场（规划/未建）', major: true, x: -275, y: 13, z: -159 },
  { id: 'south-track', text: '南校区运动场', major: true, x: 268, y: 13, z: 328 },
  { id: 'lake', text: '善德湖', major: true, x: 84, y: 16, z: -166 },
  { id: 'hill', text: '院士山', major: true, x: 118, y: 32, z: -370 },
  // —— 普通标签（白底）——
  bl('d1', '宿舍 1 栋'), bl('d2', '宿舍 2 栋'), bl('d3', '宿舍 3 栋'), bl('d4', '宿舍 4 栋'),
  bl('d5', '宿舍 5 栋'), bl('d6', '宿舍 6 栋'), bl('d7', '宿舍 7 栋'), bl('d8', '宿舍 8 栋'),
  bl('d9', '宿舍 9 栋'),
  bl('canteen', '一、二、三食堂'),
  bl('expert', '专家公寓'),
  bl('post', '校园邮局'),
  bl('waste', '垃圾站'),
  { id: 'gate-north', text: '北区南门', x: 80, y: 17, z: -24 },
  { id: 'gate-south', text: '南区北门', x: 80, y: 17, z: 27 },
  { id: 'bridge', text: '南北互通天桥', x: 222, y: 19, z: 2 },
  ...COURTS.map((c, i) => ({
    id: `court-${i}`,
    text: c.name === '篮球场 / 垃圾场' ? '篮球场' : c.name,
    x: c.x, y: 9, z: c.z,
  })),
  { id: 'garbage', text: '垃圾场', x: 262, y: 9, z: -362 },
  { id: 'huaiyuan', text: '怀德园', x: -78, y: 12, z: -356 },
  { id: 'gate-plaza', text: '北区南门广场', x: 80, y: 10, z: -70 },
  { id: 'west-gate', text: '西门', x: -348, y: 11, z: -275 },
  { id: 'jingyi-plaza', text: '精一广场（规划/未建）', x: 22, y: 10, z: -70 },
  { id: 'jingyi-ave', text: '精一大道（规划/未建）', x: 18, y: 10, z: -238 },
  { id: 'reserve', text: '预留建设用地', x: -185, y: 10, z: 400 },
  { id: 'south-green', text: '南区中西部绿地/空地', x: -175, y: 10, z: 265 },
  { id: 'gaosi', text: '高泗路', x: -265, y: 9, z: 0 },
  { id: 'danxi', text: '丹溪路 · G207', x: -398, y: 9, z: -140 },
  { id: 'danxi-aux', text: '丹溪路辅路', x: -362, y: 9, z: 170 },
  { id: 'yaogang', text: '窑港路', x: -60, y: 9, z: 532 },
]

/** 非 BUILDINGS 的可点选地物信息（山、湖、运动场、校门、天桥、球场）。 */
export const SPECIAL_INFO: Record<string, BuildingInfo> = {
  hill: {
    id: 'hill', name: '院士山', meta: '图书馆正北 · 方正绿地山体',
    desc: '北校区景观山体，山后有东西路，垃圾场/篮球场北侧无路。',
    h: 18, color: '#7fae6d', wings: [],
  },
  lake: {
    id: 'lake', name: '善德湖', meta: '北校区中心湖',
    desc: '图书馆与北区南门同在南北中轴，环湖步道成环，湖东有小岛。',
    h: 1, color: '#5e9db8', wings: [],
  },
  'south-track': {
    id: 'south-track', name: '南校区运动场', meta: '标准田径场 · 看台',
    desc: '南校区东侧胶囊形跑道与足球场，东侧四级看台。',
    h: 4, color: '#b45a41', wings: [],
  },
  'north-track': {
    id: 'north-track', name: '北校区田径场（规划/未建）', meta: '规划 / 未建',
    desc: '卫星实景为绿地，只以半透明轮廓标出。',
    h: 1, color: '#9dbb84', planned: true, wings: [],
  },
  'gate-north': {
    id: 'gate-north', name: '北区南门', meta: '高泗路北侧 · 正对善德湖',
    desc: '北校区南校门，门前广场有旗杆，与图书馆、善德湖同在中轴。',
    h: 12, color: '#f2f0e9', wings: [],
  },
  'gate-south': {
    id: 'gate-south', name: '南区北门', meta: '高泗路南侧',
    desc: '南校区北校门，与北区南门隔高泗路相对。',
    h: 12, color: '#f2f0e9', wings: [],
  },
  bridge: {
    id: 'bridge', name: '南北互通天桥', meta: '跨高泗路',
    desc: '连接南北校区的人行天桥，玻璃栏板带顶棚。',
    h: 14, color: '#9aa4a8', wings: [],
  },
}
