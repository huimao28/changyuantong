export const PAPER_SPACE = {
  xxs: 2,
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
} as const

export const PAPER_RADIUS = {
  xs: 10,
  sm: 14,
  md: 18,
  lg: 24,
  xl: 28,
  xxl: 34,
  pill: 999,
} as const

export const PAPER_TYPE = {
  hero: 32,
  display: 30,
  title: 21,
  subtitle: 17,
  card: 16,
  body: 14,
  label: 12,
  caption: 11.5,
  micro: 10.5,
} as const

// Material 3 Expressive 强调醒目、富有张力的现代无衬线字体层次
export const PAPER_FONT = {
  display: 'sans-serif',
  body: 'sans-serif',
  label: 'sans-serif-medium',
  numeric: 'sans-serif-medium',
  mono: 'monospace',
} as const

export const PAPER_SERIF_FONT = PAPER_FONT.display
export const PAPER_BODY_FONT = PAPER_FONT.body
export const PAPER_LABEL_FONT = PAPER_FONT.label
export const PAPER_NUMERIC_FONT = PAPER_FONT.numeric