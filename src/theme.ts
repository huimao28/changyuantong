export type ThemeMode = 'light' | 'dark'
export type ThemeModeSetting = 'system' | ThemeMode
export type ThemePaletteId = 'paper' | 'paperNight' | 'ocean' | 'inkjade'
export type LegacyThemePaletteId = 'fresh' | 'warm' | 'ink' | 'neon' | 'mist'
export type ThemeAccentId =
  | 'theme'
  | 'crimson'
  | 'teal'
  | 'blue'
  | 'violet'
  | 'pink'
  | 'orange'
  | 'gold'
  | 'cyan'
  | 'slate'
export type GlassLevel = 'clear' | 'balanced' | 'frosted'
export type RadiusLevel = 'soft' | 'round' | 'pill'
export type MotionLevel = 'light' | 'standard' | 'bouncy'

export interface ThemeColors {
  background: string
  canvas: [string, string, string]
  surface: string
  surfaceAlt: string
  text: string
  muted: string
  subtle: string
  line: string
  indigo: string
  indigoSoft: string
  green: string
  greenSoft: string
  amber: string
  red: string
  redSoft: string
  sky: string
  skySoft: string
  onAccent: string
  overlay: string
  shadow: string
  todayTint: string
  hero: [string, string, string]
  accent: string
  accentSoft: string
  glass: string
  glassStrong: string
  glassBorder: string
  glassHighlight: string
  navBg: string
  navBorder: string
  glow1: string
  glow2: string
  heroShadow: string
}

export interface CourseColor {
  bg: string
  text: string
  bar: string
}

export interface ThemePalette {
  id: ThemePaletteId
  name: string
  en: string
  tagline: string
  kind: ThemeMode
  defaultAccent: ThemeAccentId
  swatches: string[]
  preview: {
    bg: string
    surface: string
    hero: [string, string, string]
    accent: string
    text: string
  }
  colors: ThemeColors
}

export interface AccentVariant {
  color: string
  soft: string
  on: string
  grad: [string, string]
}

export interface AccentOption {
  id: Exclude<ThemeAccentId, 'theme'>
  name: string
  swatch: string
  light: AccentVariant
  dark: AccentVariant
}

export const ACCENT_OPTIONS: AccentOption[] = [
  {
    id: 'crimson',
    name: '常院红',
    swatch: '#9C252B',
    light: { color: '#9C252B', soft: '#FFDAD6', on: '#FFFFFF', grad: ['#B8333A', '#8B1D24'] },
    dark: { color: '#FFB4AC', soft: '#5C181E', on: '#5F131A', grad: ['#FFB4AC', '#E06D65'] },
  },
  {
    id: 'teal',
    name: '沅水青',
    swatch: '#006A60',
    light: { color: '#006A60', soft: '#9CF2E4', on: '#FFFFFF', grad: ['#008276', '#006A60'] },
    dark: { color: '#76D6C7', soft: '#004F47', on: '#003731', grad: ['#76D6C7', '#35A899'] },
  },
  {
    id: 'blue',
    name: '晴空蓝',
    swatch: '#2759B8',
    light: { color: '#2759B8', soft: '#D8E2FF', on: '#FFFFFF', grad: ['#3D71D6', '#2759B8'] },
    dark: { color: '#ADC6FF', soft: '#173E89', on: '#002E69', grad: ['#ADC6FF', '#6B99F2'] },
  },
  {
    id: 'violet',
    name: '丁香紫',
    swatch: '#6750A4',
    light: { color: '#6750A4', soft: '#EADDFF', on: '#FFFFFF', grad: ['#7F67BE', '#6750A4'] },
    dark: { color: '#D0BCFF', soft: '#4F378B', on: '#381E72', grad: ['#D0BCFF', '#9A82DB'] },
  },
  {
    id: 'pink',
    name: '桃花粉',
    swatch: '#A83265',
    light: { color: '#A83265', soft: '#FFD8E6', on: '#FFFFFF', grad: ['#C6497E', '#A83265'] },
    dark: { color: '#FFB0CC', soft: '#6E183F', on: '#5E1133', grad: ['#FFB0CC', '#E26B97'] },
  },
  {
    id: 'orange',
    name: '柑橘橙',
    swatch: '#9B4500',
    light: { color: '#9B4500', soft: '#FFDBC6', on: '#FFFFFF', grad: ['#BD5A0B', '#9B4500'] },
    dark: { color: '#FFB688', soft: '#6B2F00', on: '#532200', grad: ['#FFB688', '#DE7C3E'] },
  },
  {
    id: 'gold',
    name: '秋杏金',
    swatch: '#7F5700',
    light: { color: '#7F5700', soft: '#FFDF9E', on: '#FFFFFF', grad: ['#9D6E0A', '#7F5700'] },
    dark: { color: '#FAC04E', soft: '#5B3E00', on: '#432C00', grad: ['#FAC04E', '#C98E1D'] },
  },
  {
    id: 'cyan',
    name: '溪水蓝',
    swatch: '#006782',
    light: { color: '#006782', soft: '#BCEBFF', on: '#FFFFFF', grad: ['#0080A0', '#006782'] },
    dark: { color: '#6CD3F5', soft: '#004D62', on: '#003545', grad: ['#6CD3F5', '#34A6C9'] },
  },
  {
    id: 'slate',
    name: '岩灰蓝',
    swatch: '#465D75',
    light: { color: '#465D75', soft: '#D5E4F7', on: '#FFFFFF', grad: ['#5B748F', '#465D75'] },
    dark: { color: '#B5CBE4', soft: '#2F455C', on: '#172E44', grad: ['#B5CBE4', '#7C97B4'] },
  },
]

export const GLASS_LEVELS: { id: GlassLevel; name: string }[] = [
  { id: 'clear', name: '轻量' },
  { id: 'balanced', name: '标准' },
  { id: 'frosted', name: '浓郁' },
]

export const RADIUS_LEVELS: { id: RadiusLevel; name: string }[] = [
  { id: 'soft', name: '方圆' },
  { id: 'round', name: '灵动' },
  { id: 'pill', name: '胶囊' },
]

export const MOTION_LEVELS: { id: MotionLevel; name: string }[] = [
  { id: 'light', name: '克制' },
  { id: 'standard', name: '标准' },
  { id: 'bouncy', name: '灵动' },
]

export interface GlassTokens {
  level: GlassLevel
  surface: string
  strong: string
  border: string
  highlight: string
  navBg: string
  navBorder: string
}

export interface RadiusTokens {
  level: RadiusLevel
  sm: number
  md: number
  lg: number
  xl: number
  card: number
  sheet: number
  button: number
}

export interface SpringPreset {
  damping: number
  stiffness: number
  mass: number
}

export interface MotionTokens {
  level: MotionLevel
  fluid: boolean
  spring: SpringPreset
  springSoft: SpringPreset
  springSnappy: SpringPreset
  duration: { fast: number; base: number; slow: number }
  close: number
  stagger: number
  pressScale: number
}

/**
 * Material 3 Expressive 物理弹簧曲线预设（Spatial & Effects Springs）
 */
const SPRING_PRESETS: Record<
  MotionLevel,
  {
    spring: SpringPreset
    soft: SpringPreset
    snappy: SpringPreset
    durations: { fast: number; base: number; slow: number }
    close: number
    stagger: number
    pressScale: number
  }
> = {
  light: {
    spring: { damping: 24, stiffness: 260, mass: 0.9 },
    soft: { damping: 26, stiffness: 210, mass: 0.95 },
    snappy: { damping: 22, stiffness: 300, mass: 0.88 },
    durations: { fast: 110, base: 185, slow: 270 },
    close: 145,
    stagger: 16,
    pressScale: 0.975,
  },
  standard: {
    spring: { damping: 18, stiffness: 280, mass: 0.86 },
    soft: { damping: 20, stiffness: 230, mass: 0.9 },
    snappy: { damping: 16, stiffness: 320, mass: 0.84 },
    durations: { fast: 135, base: 220, slow: 320 },
    close: 165,
    stagger: 22,
    pressScale: 0.955,
  },
  bouncy: {
    // M3 Expressive 默认灵动弹性：富有生命力的轻微过冲与迅捷回弹
    spring: { damping: 14, stiffness: 320, mass: 0.82 },
    soft: { damping: 15, stiffness: 250, mass: 0.86 },
    snappy: { damping: 13, stiffness: 360, mass: 0.78 },
    durations: { fast: 145, base: 240, slow: 340 },
    close: 175,
    stagger: 26,
    pressScale: 0.94,
  },
}

export function getMotionTokens(level: MotionLevel, fluid: boolean): MotionTokens {
  const preset = SPRING_PRESETS[level] ?? SPRING_PRESETS.bouncy
  return {
    level,
    fluid,
    spring: preset.spring,
    springSoft: preset.soft,
    springSnappy: preset.snappy,
    duration: preset.durations,
    close: preset.close,
    stagger: preset.stagger,
    pressScale: preset.pressScale,
  }
}

const RADIUS_PRESETS: Record<RadiusLevel, Omit<RadiusTokens, 'level'>> = {
  soft: { sm: 10, md: 14, lg: 18, xl: 22, card: 20, sheet: 28, button: 16 },
  round: { sm: 12, md: 16, lg: 22, xl: 26, card: 26, sheet: 32, button: 22 },
  pill: { sm: 14, md: 18, lg: 24, xl: 28, card: 28, sheet: 36, button: 999 },
}

export function getRadiusTokens(level: RadiusLevel): RadiusTokens {
  return { level, ...(RADIUS_PRESETS[level] ?? RADIUS_PRESETS.pill) }
}

function parseRgb(value: string): [number, number, number] | null {
  const rgba = value.match(/rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/i)
  if (rgba) return [Number(rgba[1]), Number(rgba[2]), Number(rgba[3])]
  const hex = value.match(/^#([0-9a-f]{6})$/i)
  if (!hex) return null
  const num = Number.parseInt(hex[1], 16)
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255]
}

function withAlpha(value: string, alpha: number): string {
  const rgb = parseRgb(value)
  if (!rgb) return value
  const clamped = Math.max(0, Math.min(1, alpha))
  return `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${Number(clamped.toFixed(3))})`
}

/**
 * Material 3 Expressive Tonal Container 层级映射
 * 替代传统半透明毛玻璃，呈现清晰、温润、高可读的 M3 色彩表面容器。
 */
export function buildGlassTokens(
  level: GlassLevel,
  kind: ThemeMode,
  colors: ThemeColors,
): GlassTokens {
  const isDark = kind === 'dark'
  const ladder = isDark
    ? { clear: 0.88, balanced: 0.95, frosted: 1 }
    : { clear: 0.92, balanced: 0.97, frosted: 1 }
  const surfaceAlpha = ladder[level]
  const strongAlpha = 1
  const borderAlpha =
    level === 'clear'
      ? isDark
        ? 0.14
        : 0.16
      : level === 'frosted'
        ? isDark
          ? 0.24
          : 0.28
        : isDark
          ? 0.18
          : 0.22
  return {
    level,
    surface: withAlpha(colors.glass, surfaceAlpha),
    strong: withAlpha(colors.glassStrong, strongAlpha),
    border: withAlpha(colors.glassBorder, borderAlpha),
    highlight: withAlpha(
      isDark ? 'rgba(255,255,255,0.18)' : 'rgba(255,255,255,0.90)',
      isDark ? 0.14 : 0.72,
    ),
    navBg: withAlpha(colors.navBg, isDark ? 0.96 : 0.98),
    navBorder: withAlpha(colors.navBorder, borderAlpha),
  }
}

export function applyAccent(
  colors: ThemeColors,
  accentId: ThemeAccentId,
  palette: ThemePalette,
  kind: ThemeMode,
): ThemeColors {
  if (accentId === 'theme') return colors
  const option =
    ACCENT_OPTIONS.find((item) => item.id === accentId) ??
    ACCENT_OPTIONS.find((item) => item.id === palette.defaultAccent) ??
    ACCENT_OPTIONS[0]
  const variant = kind === 'dark' ? option.dark : option.light
  return {
    ...colors,
    indigo: variant.color,
    indigoSoft: variant.soft,
    sky: variant.color,
    skySoft: variant.soft,
    accent: variant.color,
    accentSoft: variant.soft,
    onAccent: variant.on,
    todayTint: variant.soft,
  }
}

export const THEME_PALETTES: ThemePalette[] = [
  {
    id: 'paper',
    name: '常院绛红',
    en: 'Changyuan Expressive',
    tagline: '默认 · M3 Expressive · 校徽绛红浅色',
    kind: 'light',
    defaultAccent: 'crimson',
    swatches: ['#FFF8F6', '#9C252B', '#FFDAD6', '#231918'],
    preview: {
      bg: '#FFF8F6',
      surface: '#FFFFFF',
      hero: ['#8B1D24', '#9C252B', '#B8333A'],
      accent: '#9C252B',
      text: '#231918',
    },
    colors: {
      background: '#FFF8F6',
      canvas: ['#FFF8F6', '#FDF2EE', '#F8EBE6'],
      surface: '#FFFFFF',
      surfaceAlt: '#F7E9E4',
      text: '#231918',
      muted: '#534341',
      subtle: '#857370',
      line: 'rgba(133,115,112,0.22)',
      indigo: '#9C252B',
      indigoSoft: '#FFDAD6',
      green: '#1D6B53',
      greenSoft: '#C6F2DF',
      amber: '#9A540E',
      red: '#BA1A1A',
      redSoft: '#FFDAD6',
      sky: '#24638A',
      skySoft: '#CEE5FF',
      onAccent: '#FFFFFF',
      overlay: 'rgba(35,25,24,0.40)',
      shadow: '#4E1D1E',
      todayTint: '#FFE5E2',
      hero: ['#8B1D24', '#9C252B', '#B8333A'],
      accent: '#9C252B',
      accentSoft: '#FFDAD6',
      glass: '#FFF2EE',
      glassStrong: '#F6E6E1',
      glassBorder: 'rgba(133,115,112,0.24)',
      glassHighlight: 'rgba(255,255,255,0.92)',
      navBg: '#F4E4DF',
      navBorder: 'rgba(133,115,112,0.20)',
      glow1: 'rgba(156,37,43,0.09)',
      glow2: 'rgba(154,84,14,0.08)',
      heroShadow: 'rgba(139,29,36,0.22)',
    },
  },
  {
    id: 'paperNight',
    name: '绛夜微光',
    en: 'Crimson Night',
    tagline: '默认 · M3 Expressive · 暗夜柔红深色',
    kind: 'dark',
    defaultAccent: 'crimson',
    swatches: ['#1A1110', '#271D1C', '#FFB4AC', '#F1DFDD'],
    preview: {
      bg: '#1A1110',
      surface: '#271D1C',
      hero: ['#68141B', '#801C24', '#9C252B'],
      accent: '#FFB4AC',
      text: '#F1DFDD',
    },
    colors: {
      background: '#1A1110',
      canvas: ['#1E1413', '#1A1110', '#140C0B'],
      surface: '#271D1C',
      surfaceAlt: '#332726',
      text: '#F1DFDD',
      muted: '#D8C2BF',
      subtle: '#A08C8A',
      line: 'rgba(216,194,191,0.16)',
      indigo: '#FFB4AC',
      indigoSoft: '#5C181E',
      green: '#82D9BC',
      greenSoft: '#124636',
      amber: '#F6BE74',
      red: '#FFB4AB',
      redSoft: '#690005',
      sky: '#99CCFA',
      skySoft: '#153F60',
      onAccent: '#5F131A',
      overlay: 'rgba(0,0,0,0.56)',
      shadow: '#000000',
      todayTint: 'rgba(255,180,172,0.16)',
      hero: ['#68141B', '#801C24', '#9C252B'],
      accent: '#FFB4AC',
      accentSoft: '#5C181E',
      glass: '#291F1E',
      glassStrong: '#342827',
      glassBorder: 'rgba(216,194,191,0.18)',
      glassHighlight: 'rgba(255,255,255,0.14)',
      navBg: '#322625',
      navBorder: 'rgba(216,194,191,0.18)',
      glow1: 'rgba(255,180,172,0.08)',
      glow2: 'rgba(246,190,116,0.07)',
      heroShadow: 'rgba(0,0,0,0.44)',
    },
  },
  {
    id: 'ocean',
    name: '沅水碧青',
    en: 'Yuanjiang Teal',
    tagline: 'M3 Expressive · 沅江青翠浅色',
    kind: 'light',
    defaultAccent: 'teal',
    swatches: ['#F4FBF8', '#006A60', '#9CF2E4', '#161D1C'],
    preview: {
      bg: '#F4FBF8',
      surface: '#FFFFFF',
      hero: ['#005A51', '#006A60', '#008276'],
      accent: '#006A60',
      text: '#161D1C',
    },
    colors: {
      background: '#F4FBF8',
      canvas: ['#F4FBF8', '#ECF5F2', '#E4F0EC'],
      surface: '#FFFFFF',
      surfaceAlt: '#E5F0EC',
      text: '#161D1C',
      muted: '#3F4947',
      subtle: '#6F7977',
      line: 'rgba(63,73,71,0.20)',
      indigo: '#006A60',
      indigoSoft: '#9CF2E4',
      green: '#1D6B53',
      greenSoft: '#C6F2DF',
      amber: '#94570D',
      red: '#BA1A1A',
      redSoft: '#FFDAD6',
      sky: '#2B6284',
      skySoft: '#CEE5FF',
      onAccent: '#FFFFFF',
      overlay: 'rgba(22,29,28,0.40)',
      shadow: '#0E3A35',
      todayTint: '#DCF4EE',
      hero: ['#005A51', '#006A60', '#008276'],
      accent: '#006A60',
      accentSoft: '#9CF2E4',
      glass: '#EEF7F4',
      glassStrong: '#E2EEEA',
      glassBorder: 'rgba(63,73,71,0.20)',
      glassHighlight: 'rgba(255,255,255,0.92)',
      navBg: '#E1EEEA',
      navBorder: 'rgba(63,73,71,0.18)',
      glow1: 'rgba(0,106,96,0.09)',
      glow2: 'rgba(43,98,132,0.08)',
      heroShadow: 'rgba(0,90,81,0.22)',
    },
  },
  {
    id: 'inkjade',
    name: '幽岚青黛',
    en: 'Deep Jade',
    tagline: 'M3 Expressive · 深邃玉翠深色',
    kind: 'dark',
    defaultAccent: 'teal',
    swatches: ['#0E1513', '#1A2220', '#76D6C7', '#DDE4E1'],
    preview: {
      bg: '#0E1513',
      surface: '#1A2220',
      hero: ['#00463F', '#00574F', '#006A60'],
      accent: '#76D6C7',
      text: '#DDE4E1',
    },
    colors: {
      background: '#0E1513',
      canvas: ['#121A18', '#0E1513', '#090F0E'],
      surface: '#1A2220',
      surfaceAlt: '#242D2B',
      text: '#DDE4E1',
      muted: '#BEC9C5',
      subtle: '#899390',
      line: 'rgba(190,201,197,0.16)',
      indigo: '#76D6C7',
      indigoSoft: '#005048',
      green: '#82D9BC',
      greenSoft: '#124636',
      amber: '#F6BE74',
      red: '#FFB4AB',
      redSoft: '#690005',
      sky: '#99CCFA',
      skySoft: '#153F60',
      onAccent: '#003731',
      overlay: 'rgba(0,0,0,0.56)',
      shadow: '#000000',
      todayTint: 'rgba(118,214,199,0.16)',
      hero: ['#00463F', '#00574F', '#006A60'],
      accent: '#76D6C7',
      accentSoft: '#005048',
      glass: '#1B2321',
      glassStrong: '#252E2C',
      glassBorder: 'rgba(190,201,197,0.18)',
      glassHighlight: 'rgba(255,255,255,0.14)',
      navBg: '#222C2A',
      navBorder: 'rgba(190,201,197,0.18)',
      glow1: 'rgba(118,214,199,0.08)',
      glow2: 'rgba(246,190,116,0.07)',
      heroShadow: 'rgba(0,0,0,0.44)',
    },
  },
]

export const DEFAULT_PALETTE_ID: ThemePaletteId = 'paper'
export const DEFAULT_LIGHT_PALETTE_ID: ThemePaletteId = 'paper'
export const DEFAULT_DARK_PALETTE_ID: ThemePaletteId = 'paperNight'

export const LEGACY_PALETTE_MIGRATION: Record<LegacyThemePaletteId, ThemePaletteId> = {
  fresh: 'ocean',
  warm: 'paper',
  ink: 'inkjade',
  neon: 'paperNight',
  mist: 'ocean',
}

export function migratePaletteId(id: string | undefined | null): ThemePaletteId | null {
  if (!id) return null
  if (THEME_PALETTES.some((theme) => theme.id === id)) return id as ThemePaletteId
  if (id in LEGACY_PALETTE_MIGRATION) return LEGACY_PALETTE_MIGRATION[id as LegacyThemePaletteId]
  return null
}

export function getThemePalette(id: ThemePaletteId): ThemePalette {
  return THEME_PALETTES.find((palette) => palette.id === id) ?? THEME_PALETTES[0]
}

export const OCEAN_COLORS: ThemeColors = THEME_PALETTES[0].colors
export const AURORA_COLORS: ThemeColors = THEME_PALETTES.find((item) => item.id === 'inkjade')!.colors

export const lightColors: ThemeColors = OCEAN_COLORS
export const darkColors: ThemeColors = AURORA_COLORS

export const lightCourseColors: CourseColor[] = [
  { bg: '#FFDAD6', text: '#5F131A', bar: '#9C252B' },
  { bg: '#C6F2DF', text: '#0B4634', bar: '#1D6B53' },
  { bg: '#EADDFF', text: '#381E72', bar: '#6750A4' },
  { bg: '#FFDF9E', text: '#4B3100', bar: '#9A540E' },
  { bg: '#CEE5FF', text: '#0A3656', bar: '#24638A' },
  { bg: '#FFD8E6', text: '#5E1133', bar: '#A83265' },
  { bg: '#D6F3D1', text: '#1A471A', bar: '#386A36' },
  { bg: '#FFDBC6', text: '#532200', bar: '#9B4500' },
]

export const darkCourseColors: CourseColor[] = [
  { bg: '#5C181E', text: '#FFDAD6', bar: '#FFB4AC' },
  { bg: '#124636', text: '#C6F2DF', bar: '#82D9BC' },
  { bg: '#46337A', text: '#EADDFF', bar: '#D0BCFF' },
  { bg: '#543A0A', text: '#FFDF9E', bar: '#FAC04E' },
  { bg: '#153F60', text: '#CEE5FF', bar: '#99CCFA' },
  { bg: '#63193A', text: '#FFD8E6', bar: '#FFB0CC' },
  { bg: '#214521', text: '#D6F3D1', bar: '#9CD696' },
  { bg: '#5C2B0A', text: '#FFDBC6', bar: '#FFB688' },
]

export const colors = lightColors
export const COURSE_COLORS = lightCourseColors

export const radii = {
  sm: 12,
  md: 18,
  lg: 24,
  xl: 28,
}
