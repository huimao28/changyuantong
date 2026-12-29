export interface ElecTrailStep {
  code: string
  value: string
  label: string
}

export interface ElecRoom {
  xiaoqu: string
  xiaoquName: string
  loudong: string
  loudongName: string
  room: string
  roomName: string
  feeItemId?: string
  feeItemName?: string
  queryParams?: Record<string, string>
  queryLevel?: number
  roomTrail?: ElecTrailStep[]
}

export interface ElecData {
  surplus: number
  totalAmp: number
  usedAmp: number
  updatedAt: number
  unit?: string
  showData?: Record<string, string>
  tipInfo?: string
  rawData?: Record<string, unknown>
}

export type ElecMeterKind = 'ac' | 'light' | 'general'

export interface ElecMeter extends ElecRoom {
  id: string
  label: string
  kind: ElecMeterKind
  addedAt: number
}

export interface ElecMetersState {
  meters: ElecMeter[]
  activeId: string
}

export const MAX_ELEC_METERS = 6
export const DEFAULT_LOW_ELEC_THRESHOLD = 20

const CONTROL_CHARS_RE = /[\u0000-\u001F\u007F]/g

function cleanStr(value: unknown, maxLen = 64): string {
  if (typeof value !== 'string') return ''
  return value.replace(CONTROL_CHARS_RE, '').trim().slice(0, maxLen)
}

export function defaultElecRoom(): ElecRoom {
  return {
    xiaoqu: '',
    xiaoquName: '',
    loudong: '',
    loudongName: '',
    room: '',
    roomName: '',
  }
}

function cleanQueryParams(raw: unknown): Record<string, string> | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined
  const out: Record<string, string> = {}
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    const ck = cleanStr(k, 48)
    const cv = typeof v === 'number' ? String(v) : cleanStr(v, 96)
    if (ck && cv) out[ck] = cv
  }
  return Object.keys(out).length > 0 ? out : undefined
}

export function isValidElecRoom(room: Partial<ElecRoom> | null | undefined): room is ElecRoom {
  if (!room || typeof room !== 'object') return false
  if (cleanQueryParams(room.queryParams)) return true
  return Boolean(cleanStr(room.xiaoqu) && cleanStr(room.loudong) && cleanStr(room.room))
}

function cleanRoomTrail(raw: unknown): ElecTrailStep[] | undefined {
  if (!Array.isArray(raw)) return undefined
  const out: ElecTrailStep[] = []
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue
    const rec = item as Record<string, unknown>
    const code = cleanStr(rec.code, 48)
    const value = typeof rec.value === 'number' ? String(rec.value) : cleanStr(rec.value, 96)
    const label = cleanStr(rec.label, 64) || value
    if (code && value) out.push({ code, value, label })
  }
  return out.length > 0 ? out : undefined
}

export function normalizeElecRoom(room: Partial<ElecRoom>): ElecRoom {
  const queryParams = cleanQueryParams(room.queryParams)
  const roomTrail = cleanRoomTrail(room.roomTrail)
  const feeItemId = cleanStr(room.feeItemId, 32)
  const feeItemName = cleanStr(room.feeItemName, 48)
  const queryLevel =
    typeof room.queryLevel === 'number' && Number.isFinite(room.queryLevel) && room.queryLevel > 0
      ? Math.floor(room.queryLevel)
      : undefined
  return {
    xiaoqu: cleanStr(room.xiaoqu, 64),
    xiaoquName: cleanStr(room.xiaoquName, 64),
    loudong: cleanStr(room.loudong, 64),
    loudongName: cleanStr(room.loudongName, 64),
    room: cleanStr(room.room, 64),
    roomName: cleanStr(room.roomName, 64),
    ...(feeItemId ? { feeItemId } : null),
    ...(feeItemName ? { feeItemName } : null),
    ...(queryParams ? { queryParams } : null),
    ...(queryLevel ? { queryLevel } : null),
    ...(roomTrail ? { roomTrail } : null),
  }
}

export function meterIdForRoom(
  room: Pick<ElecRoom, 'xiaoqu' | 'loudong' | 'room' | 'feeItemId' | 'queryParams'>,
): string {
  const fee = cleanStr(room.feeItemId, 32)
  const params = cleanQueryParams(room.queryParams)
  if (params) {
    const serialized = Object.keys(params)
      .sort()
      .map((k) => `${k}=${params[k]}`)
      .join('&')
    return fee ? `${fee}:${serialized}` : serialized
  }
  const x = cleanStr(room.xiaoqu, 64)
  const l = cleanStr(room.loudong, 64)
  const r = cleanStr(room.room, 64)
  if (!x || !l || !r) return ''
  return fee ? `${fee}:${x}|${l}|${r}` : `${x}|${l}|${r}`
}

export function inferElecMeterKind(
  room: Pick<ElecRoom, 'loudongName' | 'roomName' | 'xiaoquName'>,
): ElecMeterKind {
  const haystack = `${room.loudongName ?? ''} ${room.roomName ?? ''} ${room.xiaoquName ?? ''}`
  if (/空调|冷气|暖气|AC/i.test(haystack)) return 'ac'
  if (/照明|普通电|日光|灯光/.test(haystack)) return 'light'
  return 'general'
}

export function inferElecMeterLabel(
  room: Pick<ElecRoom, 'loudongName' | 'roomName' | 'xiaoquName'>,
  customLabel?: string,
): string {
  const custom = cleanStr(customLabel, 12)
  if (custom) return custom
  const kind = inferElecMeterKind(room)
  if (kind === 'ac') return '空调'
  if (kind === 'light') return '照明'
  return cleanStr(room.roomName, 12) || '电表'
}

export function createElecMeter(
  rawRoom: ElecRoom,
  options?: { label?: string; addedAt?: number },
): ElecMeter | null {
  const room = normalizeElecRoom(rawRoom)
  const id = meterIdForRoom(room)
  if (!id) return null
  const kind = inferElecMeterKind(room)
  const label = inferElecMeterLabel(room, options?.label)
  const addedAt =
    typeof options?.addedAt === 'number' && Number.isFinite(options.addedAt) && options.addedAt > 0
      ? Math.floor(options.addedAt)
      : Date.now()
  return {
    ...room,
    id,
    kind,
    label,
    addedAt,
  }
}

function stripBom(text: string): string {
  return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text
}

function safeParseJson(raw: string | null | undefined): unknown {
  if (typeof raw !== 'string') return null
  const trimmed = stripBom(raw).trim()
  if (!trimmed) return null
  try {
    return JSON.parse(trimmed)
  } catch {
    return null
  }
}

/**
 * Hydrate multi-meter state from AsyncStorage JSON strings.
 * Automatically migrates legacy single-room storage (`hgt.utility.room.v1`)
 * and recovers safely from corrupt or truncated payloads.
 */
export function hydrateElecMetersState(
  rawMetersJson: string | null | undefined,
  rawLegacyRoomJson: string | null | undefined,
): ElecMetersState {
  const parsed = safeParseJson(rawMetersJson)
  const meters: ElecMeter[] = []
  const seen = new Set<string>()
  let requestedActiveId = ''

  if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
    const obj = parsed as { meters?: unknown; activeId?: unknown }
    if (typeof obj.activeId === 'string') {
      requestedActiveId = cleanStr(obj.activeId, 200)
    }
    if (Array.isArray(obj.meters)) {
      for (const item of obj.meters) {
        if (meters.length >= MAX_ELEC_METERS) break
        if (!item || typeof item !== 'object') continue
        const rec = item as Partial<ElecMeter>
        const created = createElecMeter(normalizeElecRoom(rec), {
          label: typeof rec.label === 'string' ? rec.label : undefined,
          addedAt: typeof rec.addedAt === 'number' ? rec.addedAt : undefined,
        })
        if (!created || seen.has(created.id)) continue
        seen.add(created.id)
        meters.push(created)
      }
    }
  }

  // Fallback migration from legacy single-room storage
  if (meters.length === 0) {
    const legacy = safeParseJson(rawLegacyRoomJson)
    if (legacy && typeof legacy === 'object' && !Array.isArray(legacy)) {
      const migrated = createElecMeter(normalizeElecRoom(legacy as Partial<ElecRoom>))
      if (migrated) {
        meters.push(migrated)
      }
    }
  }

  const activeId =
    requestedActiveId && meters.some((m) => m.id === requestedActiveId)
      ? requestedActiveId
      : (meters[0]?.id ?? '')

  return { meters, activeId }
}

export function getActiveElecMeter(state: ElecMetersState): ElecMeter | null {
  if (!state.meters.length) return null
  return state.meters.find((m) => m.id === state.activeId) ?? state.meters[0] ?? null
}

export function elecRoomFromMeter(meter: ElecMeter | null | undefined): ElecRoom {
  if (!meter) return defaultElecRoom()
  return {
    xiaoqu: meter.xiaoqu,
    xiaoquName: meter.xiaoquName,
    loudong: meter.loudong,
    loudongName: meter.loudongName,
    room: meter.room,
    roomName: meter.roomName,
    ...(meter.feeItemId ? { feeItemId: meter.feeItemId } : null),
    ...(meter.feeItemName ? { feeItemName: meter.feeItemName } : null),
    ...(meter.queryParams ? { queryParams: meter.queryParams } : null),
    ...(meter.queryLevel ? { queryLevel: meter.queryLevel } : null),
    ...(meter.roomTrail ? { roomTrail: meter.roomTrail } : null),
  }
}

export interface UpsertMeterResult {
  state: ElecMetersState
  meter: ElecMeter | null
  status: 'added' | 'updated' | 'replaced' | 'limit' | 'invalid'
}

/**
 * Add a new meter or replace the currently active meter.
 * Always deduplicates by `xiaoqu|loudong|room` and enforces MAX_ELEC_METERS.
 */
export function upsertElecMeter(
  prev: ElecMetersState,
  rawRoom: ElecRoom,
  mode: 'add' | 'replace',
  options?: { label?: string; now?: number },
): UpsertMeterResult {
  const candidate = createElecMeter(rawRoom, {
    label: options?.label,
    addedAt: options?.now,
  })
  if (!candidate) {
    return { state: prev, meter: null, status: 'invalid' }
  }

  const existingIndex = prev.meters.findIndex((m) => m.id === candidate.id)
  if (existingIndex >= 0) {
    const existing = prev.meters[existingIndex]
    const updated: ElecMeter = {
      ...candidate,
      label: options?.label ? candidate.label : existing.label || candidate.label,
      addedAt: existing.addedAt,
    }
    const nextMeters = prev.meters.slice()
    nextMeters[existingIndex] = updated
    return {
      state: { meters: nextMeters, activeId: updated.id },
      meter: updated,
      status: 'updated',
    }
  }

  if (mode === 'replace' && prev.meters.length > 0) {
    const activeIndex = prev.meters.findIndex((m) => m.id === prev.activeId)
    const targetIndex = activeIndex >= 0 ? activeIndex : 0
    const nextMeters = prev.meters.slice()
    nextMeters[targetIndex] = candidate
    return {
      state: { meters: nextMeters, activeId: candidate.id },
      meter: candidate,
      status: 'replaced',
    }
  }

  if (prev.meters.length >= MAX_ELEC_METERS) {
    return { state: prev, meter: null, status: 'limit' }
  }

  return {
    state: {
      meters: [...prev.meters, candidate],
      activeId: candidate.id,
    },
    meter: candidate,
    status: 'added',
  }
}

export function selectElecMeter(prev: ElecMetersState, id: string): ElecMetersState {
  if (!prev.meters.some((m) => m.id === id)) return prev
  if (prev.activeId === id) return prev
  return { ...prev, activeId: id }
}

export function removeElecMeter(prev: ElecMetersState, id: string): ElecMetersState {
  const nextMeters = prev.meters.filter((m) => m.id !== id)
  if (nextMeters.length === prev.meters.length) return prev
  const nextActiveId =
    prev.activeId === id
      ? (nextMeters[0]?.id ?? '')
      : nextMeters.some((m) => m.id === prev.activeId)
        ? prev.activeId
        : (nextMeters[0]?.id ?? '')
  return { meters: nextMeters, activeId: nextActiveId }
}

export function renameElecMeter(
  prev: ElecMetersState,
  id: string,
  newLabel: string,
): ElecMetersState {
  const idx = prev.meters.findIndex((m) => m.id === id)
  if (idx < 0) return prev
  const target = prev.meters[idx]
  const sanitized = inferElecMeterLabel(target, newLabel)
  if (sanitized === target.label) return prev
  const nextMeters = prev.meters.slice()
  nextMeters[idx] = { ...target, label: sanitized }
  return { ...prev, meters: nextMeters }
}

export interface MeterRefreshOutcome {
  id: string
  data?: ElecData
  error?: string
}

/**
 * Merge parallel refresh outcomes into cached meter readings without:
 * 1. wiping successful/stale meters when another meter fails;
 * 2. re-introducing a meter that was removed while the refresh was in flight.
 */
export function mergeMeterRefreshResults(
  currentMeters: ElecMeter[],
  prevDataById: Record<string, ElecData>,
  prevErrorsById: Record<string, string>,
  outcomes: MeterRefreshOutcome[],
): {
  dataById: Record<string, ElecData>
  errorsById: Record<string, string>
} {
  const validIds = new Set(currentMeters.map((m) => m.id))
  const nextData: Record<string, ElecData> = {}
  const nextErrors: Record<string, string> = {}

  for (const id of validIds) {
    if (prevDataById[id]) nextData[id] = prevDataById[id]
    if (prevErrorsById[id]) nextErrors[id] = prevErrorsById[id]
  }

  for (const outcome of outcomes) {
    if (!validIds.has(outcome.id)) continue
    if (outcome.data) {
      nextData[outcome.id] = outcome.data
      delete nextErrors[outcome.id]
    } else if (outcome.error) {
      nextErrors[outcome.id] = outcome.error
    }
  }

  return { dataById: nextData, errorsById: nextErrors }
}

export function calcElecUsedRatio(elec: ElecData | null | undefined): number {
  if (!elec) return 0
  const total = Number(elec.totalAmp)
  const used = Number(elec.usedAmp)
  if (!Number.isFinite(total) || total <= 0 || !Number.isFinite(used) || used <= 0) {
    return 0
  }
  return Math.max(0, Math.min(1, used / total))
}

export function isLowElec(
  elec: ElecData | null | undefined,
  threshold = DEFAULT_LOW_ELEC_THRESHOLD,
): boolean {
  if (!elec) return false
  const surplus = Number(elec.surplus)
  if (!Number.isFinite(surplus)) return false
  return surplus < threshold
}

export function formatHeroElecSummary(
  meters: ElecMeter[],
  dataById: Record<string, ElecData>,
  loggedIn: boolean,
): string {
  if (!loggedIn) return '未登录'
  if (!meters.length) return '未选房间'
  if (meters.length === 1) {
    const d = dataById[meters[0].id]
    return d ? `${d.surplus.toFixed(1)} 度` : '--'
  }
  return meters
    .slice(0, 2)
    .map((m) => {
      const d = dataById[m.id]
      return `${m.label} ${d ? d.surplus.toFixed(0) : '--'}`
    })
    .join(' · ')
}
