export type Wing = { x: number; z: number; w: number; d: number }
export type BuildingInfo = {
  id: string
  name: string
  meta: string
  desc: string
  h: number
  color: string
  roof?: string
  planned?: boolean
  wings: Wing[]
}

const court = (x: number, z: number, w: number, d: number, t = 16): Wing[] => [
  { x, z: z - d / 2 + t / 2, w, d: t },
  { x, z: z + d / 2 - t / 2, w, d: t },
  { x: x - w / 2 + t / 2, z, w: t, d: d - t * 2 },
  { x: x + w / 2 - t / 2, z, w: t, d: d - t * 2 },
]
const dorm = (id: string, name: string, x: number, z: number, w: number, d: number, h = 22.2): BuildingInfo => ({
  id, name, meta: `${Math.round(h / 3.7)} 层 · 高 ${h} 米`, desc: '北校区学生宿舍，白墙、深灰窗带、平屋顶，围合内庭院。',
  h, color: '#f2f0e9', wings: court(x, z, w, d),
})

/** 坐标与网页版 3D 模型一致：x 向东、z 向南，单位米；经规划图、官网航拍、高德卫星与 OSM 校准。 */
export const BUILDINGS: BuildingInfo[] = [
  dorm('d1', '学生宿舍 1 栋', -274, -388, 84, 58),
  dorm('d2', '学生宿舍 2 栋', -182, -388, 84, 58),
  dorm('d5', '学生宿舍 5 栋 · 怀德园', -78, -388, 68, 58),
  dorm('d6', '学生宿舍 6 栋', -2, -388, 68, 58),
  dorm('d3', '学生宿舍 3 栋', -274, -310, 84, 56),
  { id: 'canteen', name: '一、二、三食堂', meta: '3 层 · 高 16.8 米', desc: '位于宿舍 3 栋与 4 栋之间、智能制造学院以北。', h: 16.8, color: '#f0e9da', wings: [{ x: -181, z: -310, w: 86, d: 56 }] },
  dorm('d4', '学生宿舍 4 栋', -72, -310, 76, 56),
  dorm('d7', '学生宿舍 7 栋', 230, -310, 64, 56),
  { id: 'expert', name: '专家公寓', meta: '11 层 · 高 33 米', desc: '北校区东北侧教师公寓，宿舍 7 栋以东、9 栋以北。', h: 33, color: '#f2f0e9', wings: [{ x: 298, z: -310, w: 52, d: 56 }] },
  dorm('d8', '学生宿舍 8 栋', 230, -226, 64, 60, 18.6),
  dorm('d9', '学生宿舍 9 栋', 298, -226, 52, 60),
  { id: 'post', name: '校园邮局', meta: '怀德园旁 · 单层', desc: '宿舍 5 栋西侧、组间路廊东缘。', h: 5.5, color: '#eef0ec', wings: [{ x: -116, z: -388, w: 8, d: 24 }] },
  { id: 'waste', name: '垃圾站', meta: '垃圾场西端 · 单层', desc: '院士山东北角小房子，右边同片场地为垃圾场，北侧与东侧无路。', h: 5, color: '#dfe3da', wings: [{ x: 203, z: -382, w: 15, d: 15 }] },
  {
    id: 'jinggong', name: '精工楼 · 智能制造学院', meta: '5 层 · 高 23.1 米',
    desc: '食堂以南、善德湖以西、精进楼以北，北/西/南三翼围合、内庭院向东开口。', h: 23.1, color: '#f4f4f1',
    wings: [
      { x: -116, z: -239, w: 96, d: 18 }, { x: -116, z: -189, w: 96, d: 18 },
      { x: -155, z: -214, w: 18, d: 32 },
    ],
  },
  {
    id: 'jingcui', name: '精粹楼 · 管理/药学院', meta: '5 层 · 高 21.1 米',
    desc: '善德湖以东、宿舍 8/9 栋以南，管理学院与药学院同楼。', h: 21.1, color: '#f4f4f1',
    wings: court(253, -146, 102, 60, 17),
  },
  {
    id: 'jingjin', name: '精进楼 · 人文艺术学院 / 教育学院', meta: '5 层 · 高 20.8 米',
    desc: '人文艺术学院、教育学院与马克思主义学院同楼；方形围合楼，东侧整截长翼向东伸出、东端收直。湖南岸西侧，正对信息学院。',
    h: 20.8, color: '#f4f4f1', roof: '#c9cbc2',
    wings: [
      ...court(-133, -108, 104, 100, 18),
      { x: -45.5, z: -141.5, w: 71, d: 33 },
    ],
  },
  {
    id: 'jingyi', name: '精一楼 · 行政办公楼', meta: '5 层 · 高 20.8 米',
    desc: '精进楼东南相对独立的较小方形围合楼，右侧没有停车场。', h: 20.8, color: '#f4f4f1', roof: '#c9cbc2',
    wings: court(-40, -70, 60, 56, 15),
  },
  { id: 'jinghui', name: '精慧楼 · 智能信息学院', meta: '5 层 · 高 21.1 米', desc: '善德湖以南、北区南门广场以东，与精进楼隔广场正对。', h: 21.1, color: '#f4f4f1', wings: [{ x: 169, z: -70, w: 86, d: 60 }] },
  { id: 'jingjian', name: '精建楼 · 智能建筑学院', meta: '5 层 · 高 21.1 米', desc: '北校区东南，围合内庭院，南翼红色端墙。', h: 21.1, color: '#f4f4f1', wings: court(275, -70, 86, 60, 17) },
  {
    id: 'library', name: '善卷书院图书馆', meta: '馆藏 137 万册 · 6 层 · 高 34.2 米',
    desc: '善德湖北岸，与善德湖、北区南门同在南北中轴；红砖立面、浅灰蓝大挑檐。', h: 34.2, color: '#8e4a38', roof: '#8fa5ae',
    wings: [{ x: 80, z: -258, w: 92, d: 78 }],
  },
  { id: 'hall', name: '会堂 · 音乐馆/艺术馆', meta: '2 层 · 高 18.45 米', desc: '南校区北侧椭圆会堂，深色椭圆屋顶。', h: 18.5, color: '#eef0ec', roof: '#565d61', wings: [{ x: 155, z: 108, w: 104, d: 76 }] },
  { id: 'gym', name: '体育馆', meta: '2 层 · 高 18.15 米', desc: '会堂以东，体育馆与训练馆两座浅灰大屋面体量。', h: 15, color: '#e8ebec', wings: [{ x: 262, z: 94, w: 104, d: 76 }, { x: 262, z: 170, w: 104, d: 62 }] },
  { id: 'jingcai', name: '精彩楼 · 学生活动中心（规划/未建）', meta: '规划 / 未建', desc: '卫星实景为绿地，只以半透明轮廓标出。', h: 7, color: '#d8e2d2', planned: true, wings: court(155, 188, 104, 56, 14) },
  { id: 'south-canteen', name: '南校区食堂（规划/未建）', meta: '规划 / 未建', desc: '南区中西部尚是绿地空地。', h: 8, color: '#d8e2d2', planned: true, wings: [{ x: -28, z: 348, w: 96, d: 84 }] },
  { id: 'south-dorm1', name: '学生公寓 24–27 栋（规划/未建）', meta: '规划 / 未建', desc: '田径场以西，卫星实景未建成。', h: 10, color: '#d8e2d2', planned: true, wings: court(145, 272, 112, 68, 16) },
  { id: 'south-dorm2', name: '学生公寓 24–27 栋（规划/未建）', meta: '规划 / 未建', desc: '田径场以西，卫星实景未建成。', h: 10, color: '#d8e2d2', planned: true, wings: court(145, 372, 112, 104, 16) },
  { id: 'south-dorm3', name: '学生公寓 24–27 栋（规划/未建）', meta: '规划 / 未建', desc: '校区南部，卫星实景未建成。', h: 10, color: '#d8e2d2', planned: true, wings: court(145, 472, 112, 60, 16) },
]

export type Road = { pts: [number, number][]; w: number; color: string; y?: number }
const MAIN = '#5d6468'
const BRANCH = '#6b7175'
const PATH = '#cfc9b8'
export const ROADS: Road[] = [
  { pts: [[-420, 0], [760, 0]], w: 44, color: '#454b4e', y: 0.34 },
  { pts: [[-398, -620], [-398, 700]], w: 34, color: '#4b5154', y: 0.34 },
  { pts: [[-398, -560], [-362, -505], [-362, 532]], w: 14, color: '#565d60', y: 0.38 },
  { pts: [[-398, 532], [760, 532]], w: 36, color: '#4b5154', y: 0.34 },
  { pts: [[-332, -425], [186, -425]], w: 12, color: MAIN },
  { pts: [[-332, -348], [52, -348]], w: 14, color: MAIN },
  { pts: [[186, -348], [340, -348]], w: 14, color: MAIN },
  { pts: [[-362, -275], [18, -275]], w: 10, color: MAIN },
  { pts: [[186, -275], [348, -275]], w: 11, color: BRANCH },
  { pts: [[186, -184], [356, -184]], w: 12, color: MAIN },
  { pts: [[-193, -172], [2, -172]], w: 9, color: BRANCH },
  { pts: [[-193, -32], [45, -32]], w: 10, color: MAIN },
  { pts: [[-332, -425], [-332, -275]], w: 12, color: MAIN },
  { pts: [[340, -348], [348, -275], [356, -184], [364, -108], [368, -64], [364, -42], [348, -32], [115, -31]], w: 10, color: MAIN },
  { pts: [[-126, -425], [-126, -275]], w: 13, color: MAIN },
  { pts: [[18, -348], [18, -210]], w: 11, color: BRANCH },
  { pts: [[-193, -275], [-193, -32]], w: 12, color: MAIN },
  { pts: [[186, -425], [186, -110]], w: 12, color: MAIN },
  { pts: [[52, -425], [52, -310]], w: 11, color: MAIN },
  { pts: [[-28, -310], [186, -310]], w: 10, color: MAIN },
  { pts: [[-52, -275], [-52, -158]], w: 10, color: MAIN },
  { pts: [[118, -114], [150, -108], [364, -108]], w: 8, color: BRANCH },
  { pts: [[80, -24], [80, -108]], w: 7, color: PATH, y: 0.62 },
  { pts: [[45, -70], [115, -70]], w: 5, color: PATH, y: 0.62 },
  { pts: [[60, 44], [342, 44]], w: 14, color: MAIN },
  { pts: [[342, 44], [342, 532]], w: 12, color: MAIN },
  { pts: [[205, 214], [342, 214]], w: 11, color: BRANCH },
  { pts: [[205, 214], [205, 488]], w: 10, color: BRANCH },
  { pts: [[205, 488], [342, 488]], w: 11, color: BRANCH },
  { pts: [[80, 21], [80, 77]], w: 7, color: PATH, y: 0.62 },
]

export const LAKE_PTS: [number, number][] = [
  [8, -200], [18, -206], [40, -210], [62, -206], [80, -203], [98, -206], [120, -210],
  [142, -216], [158, -222], [168, -208], [170, -188], [168, -166], [160, -148],
  [144, -136], [122, -130], [100, -126], [80, -122], [62, -121], [48, -128],
  [34, -140], [20, -154], [8, -170], [4, -188],
]
export const HILL = { x0: 58, x1: 178, z0: -420, z1: -320, h: 18 }
export const COURTS = [
  { x: -255, z: -445, w: 96, d: 27, color: '#5a5fa8', name: '篮球场' },
  { x: -95, z: -445, w: 110, d: 22, color: '#3f8a7d', name: '羽毛球场' },
  { x: 45, z: -445, w: 76, d: 27, color: '#4d8a5a', name: '网球场' },
  { x: 262, z: -382, w: 96, d: 27, color: '#5a5fa8', name: '篮球场 / 垃圾场' },
  { x: 240, z: 462, w: 96, d: 27, color: '#5a5fa8', name: '篮球场' },
  { x: 312, z: 462, w: 36, d: 27, color: '#4d8a5a', name: '网球场' },
]
export const VIEWS = [
  { id: 'all', label: '全景', target: [20, 0, 30] as const, dist: 980, az: 0.65, pol: 0.92 },
  { id: 'north', label: '北校区', target: [10, 0, -230] as const, dist: 720, az: 0.65, pol: 0.95 },
  { id: 'south', label: '南校区', target: [110, 0, 270] as const, dist: 720, az: 0.65, pol: 0.95 },
  { id: 'library', label: '图书馆', target: [80, 0, -210] as const, dist: 380, az: 0.5, pol: 1.05 },
  { id: 'jingjin', label: '精进楼', target: [-80, 0, -100] as const, dist: 380, az: 0.6, pol: 1.05 },
] as const
export type ViewId = (typeof VIEWS)[number]['id']
