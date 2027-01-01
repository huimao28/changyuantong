import AsyncStorage from '@react-native-async-storage/async-storage'
import * as SecureStore from 'expo-secure-store'
import { QWEATHER_API_HOST, QWEATHER_API_KEY } from '../config/weather'
import type { CurrentWeather, HourWeather, WeatherDay, WeatherKind, WeatherLocation } from '../types'
import { fetchQWeather } from './qweather'
import {
  apparentTemperature,
  fetchWeather,
  popBaseline,
  precipTypeFor,
  WEATHER_TEXT,
  weatherLocationKey,
  windDirectionText,
  windLevel,
  type ForecastData,
} from './weather'

export type WeatherSourceId =
  | 'open-meteo-auto'
  | 'open-meteo-cma'
  | 'open-meteo-ecmwf'
  | 'china'
  | 'met-norway'
  | 'qweather'
  | 'openweather'

export interface WeatherSourceMeta {
  id: WeatherSourceId
  name: string
  shortName: string
  desc: string
  requiresKey: boolean
  tag: string
}

export const WEATHER_SOURCES: WeatherSourceMeta[] = [
  {
    id: 'open-meteo-auto',
    name: 'Open-Meteo（自动最优）',
    shortName: 'Open-Meteo',
    desc: '瑞士开源免费天气源，字段最全（逐时 / 7 日 / 日出日落 / UV / 气压）',
    requiresKey: false,
    tag: '推荐 · 免 Key',
  },
  {
    id: 'open-meteo-cma',
    name: '中国气象局 CMA 模型',
    shortName: 'CMA 模型',
    desc: '通过 Open-Meteo 调用中国气象局 GRAPES 数值预报模型',
    requiresKey: false,
    tag: '国内模型 · 免 Key',
  },
  {
    id: 'open-meteo-ecmwf',
    name: '欧洲气象中心 ECMWF',
    shortName: 'ECMWF',
    desc: '欧洲中期天气预报中心 IFS 模型，中长期气温与降水趋势较准',
    requiresKey: false,
    tag: '高精度 · 免 Key',
  },
  {
    id: 'china',
    name: '中国源（Breezy 同款）',
    shortName: '中国源',
    desc: '小米 / 彩云聚合国内实况与国控站数据，缺失的紫外线与气压自动由 Open-Meteo 补齐',
    requiresKey: false,
    tag: '国内实况 · 免 Key',
  },
  {
    id: 'met-norway',
    name: '挪威气象局 MET Norway',
    shortName: 'MET Norway',
    desc: 'Breezy Weather 内置经典公益源（Yr.no），全球覆盖、稳定免 Key',
    requiresKey: false,
    tag: '公益源 · 免 Key',
  },
  {
    id: 'qweather',
    name: '和风天气（QWeather）',
    shortName: '和风天气',
    desc: '国内分钟级商业天气源，需自备和风开发者 API Host 与 Key',
    requiresKey: true,
    tag: '自备 Key',
  },
  {
    id: 'openweather',
    name: 'OpenWeather',
    shortName: 'OpenWeather',
    desc: '全球老牌天气源，免费账号每天 1000 次额度，需自备 API Key',
    requiresKey: true,
    tag: '自备 Key',
  },
]

export const DEFAULT_WEATHER_SOURCE: WeatherSourceId = 'open-meteo-auto'

const SOURCE_STORAGE_KEY = 'cyt.weather.source.v1'
const KEYS_SECURE_KEY = 'cyt.weather.keys.v1'

export interface WeatherApiKeys {
  qweatherHost: string
  qweatherKey: string
  openWeatherKey: string
}

const EMPTY_KEYS: WeatherApiKeys = {
  qweatherHost: '',
  qweatherKey: '',
  openWeatherKey: '',
}

export function getWeatherSourceMeta(id: WeatherSourceId): WeatherSourceMeta {
  return WEATHER_SOURCES.find((s) => s.id === id) ?? WEATHER_SOURCES[0]
}

export async function readWeatherSourceId(): Promise<WeatherSourceId> {
  try {
    const raw = await AsyncStorage.getItem(SOURCE_STORAGE_KEY)
    if (raw && WEATHER_SOURCES.some((s) => s.id === raw)) {
      return raw as WeatherSourceId
    }
  } catch {
    /* 忽略 */
  }
  return DEFAULT_WEATHER_SOURCE
}

export async function saveWeatherSourceId(id: WeatherSourceId): Promise<void> {
  await AsyncStorage.setItem(SOURCE_STORAGE_KEY, id)
}

export async function readWeatherApiKeys(): Promise<WeatherApiKeys> {
  try {
    const raw = await SecureStore.getItemAsync(KEYS_SECURE_KEY)
    if (!raw) {
      return {
        qweatherHost: QWEATHER_API_HOST,
        qweatherKey: QWEATHER_API_KEY,
        openWeatherKey: '',
      }
    }
    const parsed = JSON.parse(raw) as Partial<WeatherApiKeys>
    return {
      qweatherHost: (parsed.qweatherHost ?? '').trim() || QWEATHER_API_HOST,
      qweatherKey: (parsed.qweatherKey ?? '').trim() || QWEATHER_API_KEY,
      openWeatherKey: (parsed.openWeatherKey ?? '').trim(),
    }
  } catch {
    return {
      ...EMPTY_KEYS,
      qweatherHost: QWEATHER_API_HOST,
      qweatherKey: QWEATHER_API_KEY,
    }
  }
}

export async function saveWeatherApiKeys(patch: Partial<WeatherApiKeys>): Promise<WeatherApiKeys> {
  const current = await readWeatherApiKeys()
  const next: WeatherApiKeys = {
    qweatherHost: (patch.qweatherHost ?? current.qweatherHost).trim(),
    qweatherKey: (patch.qweatherKey ?? current.qweatherKey).trim(),
    openWeatherKey: (patch.openWeatherKey ?? current.openWeatherKey).trim(),
  }
  await SecureStore.setItemAsync(KEYS_SECURE_KEY, JSON.stringify(next))
  return next
}

// ---------------------------------------------------------------------------
// 1. 中国源（Breezy Weather 同款小米/彩云聚合接口，常德市 weathercn:101250601）
// ---------------------------------------------------------------------------

function kindFromChinaCode(codeStr?: string | number): WeatherKind {
  const code = Number(codeStr)
  if (!Number.isFinite(code)) return 'cloudy'
  if (code === 0) return 'sunny'
  if (code === 1) return 'partly'
  if (code === 2) return 'overcast'
  if (code === 3 || code === 7 || code === 21) return 'lightRain'
  if (code === 4 || code === 5) return 'thunderstorm'
  if (code === 6) return 'sleet'
  if (code === 8 || code === 22) return 'moderateRain'
  if (code === 9 || code === 23) return 'heavyRain'
  if (code >= 10 && code <= 12) return 'rainstorm'
  if (code >= 24 && code <= 25) return 'rainstorm'
  if (code === 13 || code === 14 || code === 26) return 'lightSnow'
  if (code === 15 || code === 27) return 'moderateSnow'
  if (code === 16 || code === 17 || code === 28) return 'heavySnow'
  if (code === 18 || code === 32 || code === 49 || code === 57 || code === 58) return 'fog'
  if (code === 19) return 'sleet'
  if (code === 20 || code === 29 || code === 30 || code === 31) return 'dust'
  if (code >= 53 && code <= 56) return 'haze'
  return 'cloudy'
}

interface XiaomiWeatherResp {
  current?: {
    temperature?: { value?: string }
    feelsLike?: { value?: string }
    humidity?: { value?: string }
    pressure?: { value?: string }
    visibility?: { value?: string }
    uvIndex?: string
    weather?: string
    pubTime?: string
    wind?: {
      direction?: { value?: string }
      speed?: { value?: string }
    }
  }
  forecastHourly?: {
    temperature?: { value?: number[] }
    weather?: { value?: number[] }
    wind?: { value?: { speed?: string; direction?: string }[] }
    pubTime?: string
  }
  forecastDaily?: {
    pubTime?: string
    temperature?: { value?: { from?: string; to?: string }[] }
    weather?: { value?: { from?: string; to?: string }[] }
    humidity?: { value?: { from?: string; to?: string }[] }
    precipitationProbability?: { value?: string[] }
    sunRiseSet?: { value?: { from?: string; to?: string }[] }
    wind?: {
      speed?: { value?: { from?: string; to?: string }[] }
      direction?: { value?: { from?: string; to?: string }[] }
    }
  }
}

function isoDateLocal(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
    date.getDate(),
  ).padStart(2, '0')}`
}

function extractHHmmAny(raw?: string): string | undefined {
  if (!raw) return undefined
  const m = raw.match(/(\d{2}:\d{2})/)
  return m ? m[1] : undefined
}

async function fetchChinaWeather(
  location: WeatherLocation,
  signal?: AbortSignal,
): Promise<ForecastData> {
  const url =
    `https://weatherapi.market.xiaomi.com/wtr-v3/weather/all` +
    `?latitude=${location.lat.toFixed(4)}&longitude=${location.lon.toFixed(4)}` +
    `&isLocated=true&locationKey=weathercn%3A101250601&days=15` +
    `&appKey=weather20151024&sign=zUFJoAR2ZVrDy1vF3D07&romVersion=7.2.16` +
    `&appVersion=87&alpha=false&isGlobal=false&device=cancro&modDevice=&locale=zh_cn`

  // 同时轻量拉取 Open-Meteo 补齐中国源缺失的紫外线/气压/多日逐时字段（Breezy 次级源思路）
  const [res, supplement] = await Promise.all([
    fetch(url, { signal }),
    fetchWeather(location, signal).catch(() => null),
  ])

  if (!res.ok) throw new Error(`中国天气源返回 ${res.status}`)
  const data = (await res.json()) as XiaomiWeatherResp
  if (!data.current || !data.forecastDaily?.temperature?.value?.length) {
    throw new Error('中国天气源数据不完整')
  }

  const now = new Date()
  const hourlyByDate: Record<string, Record<number, HourWeather>> = {}

  // 合并 Open-Meteo 逐时作底，再以中国源 24h 逐时覆盖
  if (supplement) {
    for (const [iso, d] of Object.entries(supplement.days)) {
      hourlyByDate[iso] = { ...d.hourly }
    }
  }

  const hTemps = data.forecastHourly?.temperature?.value ?? []
  const hWeathers = data.forecastHourly?.weather?.value ?? []
  const hWinds = data.forecastHourly?.wind?.value ?? []
  const hPub = data.forecastHourly?.pubTime ? Date.parse(data.forecastHourly.pubTime) : now.getTime()
  const hStart = Number.isFinite(hPub) ? new Date(hPub) : now

  hTemps.forEach((tempVal, idx) => {
    const tDate = new Date(hStart.getTime() + idx * 3600 * 1000)
    const dIso = isoDateLocal(tDate)
    const hr = tDate.getHours()
    const kind = kindFromChinaCode(hWeathers[idx])
    const windSpeed = Number(hWinds[idx]?.speed ?? 0)
    const prevSlot = hourlyByDate[dIso]?.[hr]
    if (!hourlyByDate[dIso]) hourlyByDate[dIso] = {}
    hourlyByDate[dIso][hr] = {
      temp: Math.round(tempVal),
      kind,
      pop: prevSlot?.pop ?? popBaseline(kind),
      feels: prevSlot?.feels ?? Math.round(tempVal),
      wind: Number.isFinite(windSpeed) && windSpeed > 0 ? windLevel(windSpeed) : prevSlot?.wind ?? '2级',
      precip: prevSlot?.precip ?? 0,
      precipType: prevSlot?.precipType ?? 'none',
    }
  })

  const days: Record<string, WeatherDay> = {}
  const dailyTemps = data.forecastDaily.temperature.value
  const dailyWeathers = data.forecastDaily.weather?.value ?? []
  const dailyHumid = data.forecastDaily.humidity?.value ?? []
  const dailyPop = data.forecastDaily.precipitationProbability?.value ?? []
  const dailySun = data.forecastDaily.sunRiseSet?.value ?? []
  const dailyWindSpeed = data.forecastDaily.wind?.speed?.value ?? []
  const dailyWindDir = data.forecastDaily.wind?.direction?.value ?? []

  dailyTemps.forEach((item, idx) => {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + idx)
    const iso = isoDateLocal(d)
    const high = Math.round(Number(item.from ?? item.to ?? 20))
    const low = Math.round(Number(item.to ?? item.from ?? 10))
    const kind = kindFromChinaCode(dailyWeathers[idx]?.from)
    const supDay = supplement?.days[iso]
    const popVal = Number(dailyPop[idx])
    const humVal = Number(dailyHumid[idx]?.from ?? dailyHumid[idx]?.to)
    const wSpd = Number(dailyWindSpeed[idx]?.from ?? dailyWindSpeed[idx]?.to ?? 0)
    const wDir = Number(dailyWindDir[idx]?.from)

    days[iso] = {
      iso,
      kind,
      text: WEATHER_TEXT[kind],
      high: Math.max(high, low),
      low: Math.min(high, low),
      humidity: Number.isFinite(humVal) ? Math.round(humVal) : supDay?.humidity ?? 60,
      wind: Number.isFinite(wSpd) && wSpd > 0 ? windLevel(wSpd) : supDay?.wind ?? '2级',
      pop: Number.isFinite(popVal) ? Math.round(popVal) : supDay?.pop ?? popBaseline(kind),
      precip: supDay?.precip ?? 0,
      precipType: supDay?.precipType ?? precipTypeFor(kind, supDay?.precip ?? 0),
      sunrise: extractHHmmAny(dailySun[idx]?.from) ?? supDay?.sunrise,
      sunset: extractHHmmAny(dailySun[idx]?.to) ?? supDay?.sunset,
      uvIndex: supDay?.uvIndex,
      windDir: Number.isFinite(wDir) ? windDirectionText(wDir) : supDay?.windDir,
      hourly: hourlyByDate[iso] ?? {},
    }
  })

  const curTemp = Math.round(Number(data.current.temperature?.value ?? supplement?.current.temp ?? 18))
  const curKind = kindFromChinaCode(data.current.weather)
  const curHum = Math.round(Number(data.current.humidity?.value ?? supplement?.current.humidity ?? 60))
  const curWindSpd = Number(data.current.wind?.speed?.value ?? supplement?.current.windSpeed ?? 6)
  const curWindDirDeg = Number(data.current.wind?.direction?.value)
  const curFeels = Number(data.current.feelsLike?.value)
  const curPressure = Number(data.current.pressure?.value)
  const curVis = Number(data.current.visibility?.value)
  const curUv = Number(data.current.uvIndex)
  const curHour = now.getHours()

  const current: CurrentWeather = {
    temp: curTemp,
    kind: curKind,
    pop: days[isoDateLocal(now)]?.pop ?? popBaseline(curKind),
    humidity: curHum,
    wind: windLevel(Number.isFinite(curWindSpd) ? curWindSpd : 6),
    isDay: curHour >= 6 && curHour < 18,
    precip: supplement?.current.precip ?? 0,
    precipType: supplement?.current.precipType ?? 'none',
    feels: Number.isFinite(curFeels)
      ? Math.round(curFeels)
      : apparentTemperature(curTemp, curHum, Number.isFinite(curWindSpd) ? curWindSpd : 6),
    windDir: Number.isFinite(curWindDirDeg)
      ? windDirectionText(curWindDirDeg)
      : supplement?.current.windDir,
    windSpeed: Number.isFinite(curWindSpd) ? Math.round(curWindSpd) : supplement?.current.windSpeed,
    pressure:
      Number.isFinite(curPressure) && curPressure > 500
        ? Math.round(curPressure)
        : supplement?.current.pressure,
    visibility: Number.isFinite(curVis) && curVis > 0 ? Math.round(curVis) : supplement?.current.visibility,
    uvIndex: Number.isFinite(curUv) ? Math.round(curUv) : supplement?.current.uvIndex,
    cloudCover: supplement?.current.cloudCover,
    dewPoint: supplement?.current.dewPoint,
  }

  const obs = data.current.pubTime ? Date.parse(data.current.pubTime) : Date.now()
  return {
    current,
    days,
    observedAt: Number.isFinite(obs) ? obs : Date.now(),
    updatedAt: Date.now(),
    source: '中国源（Breezy 同款）',
    locationKey: weatherLocationKey(location),
  }
}

// ---------------------------------------------------------------------------
// 2. 挪威气象局 MET Norway（Yr.no，免费免 Key）
// ---------------------------------------------------------------------------

function kindFromMetSymbol(symbol?: string): WeatherKind {
  if (!symbol) return 'cloudy'
  const s = symbol.toLowerCase()
  if (s.includes('thunder')) return 'thunderstorm'
  if (s.includes('sleet')) return 'sleet'
  if (s.includes('heavysnow')) return 'heavySnow'
  if (s.includes('lightsnow')) return 'lightSnow'
  if (s.includes('snow')) return 'moderateSnow'
  if (s.includes('heavyrain')) return 'heavyRain'
  if (s.includes('lightrain')) return 'lightRain'
  if (s.includes('rain')) return 'moderateRain'
  if (s.includes('fog')) return 'fog'
  if (s.includes('clearsky')) return 'sunny'
  if (s.includes('fair') || s.includes('partlycloudy')) return 'partly'
  if (s.includes('cloudy')) return 'overcast'
  return 'cloudy'
}

interface MetNorwayResp {
  properties?: {
    meta?: { updated_at?: string }
    timeseries?: {
      time: string
      data: {
        instant?: {
          details?: {
            air_temperature?: number
            relative_humidity?: number
            wind_speed?: number
            wind_from_direction?: number
            air_pressure_at_sea_level?: number
            cloud_area_fraction?: number
          }
        }
        next_1_hours?: {
          summary?: { symbol_code?: string }
          details?: { precipitation_amount?: number }
        }
        next_6_hours?: {
          summary?: { symbol_code?: string }
          details?: { precipitation_amount?: number }
        }
      }
    }[]
  }
}

async function fetchMetNorwayWeather(
  location: WeatherLocation,
  signal?: AbortSignal,
): Promise<ForecastData> {
  const url = `https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=${location.lat.toFixed(
    4,
  )}&lon=${location.lon.toFixed(4)}`
  const res = await fetch(url, {
    signal,
    headers: {
      'User-Agent': 'Changyuantong/1.2 (https://github.com/huimao28/changyuantong)',
      Accept: 'application/json',
    },
  })
  if (!res.ok) throw new Error(`MET Norway 返回 ${res.status}`)
  const raw = (await res.json()) as MetNorwayResp
  const series = raw.properties?.timeseries ?? []
  if (!series.length) throw new Error('MET Norway 数据不完整')

  const hourlyByDate: Record<string, Record<number, HourWeather>> = {}
  const dayBuckets = new Map<
    string,
    { temps: number[]; hums: number[]; winds: number[]; precips: number[]; kinds: WeatherKind[] }
  >()

  for (const entry of series) {
    const dt = new Date(entry.time)
    if (!Number.isFinite(dt.getTime())) continue
    const dIso = isoDateLocal(dt)
    const hr = dt.getHours()
    const det = entry.data.instant?.details
    const temp = det?.air_temperature
    if (typeof temp !== 'number') continue
    const hum = Math.round(det?.relative_humidity ?? 60)
    const windKmh = (det?.wind_speed ?? 0) * 3.6
    const sym =
      entry.data.next_1_hours?.summary?.symbol_code ??
      entry.data.next_6_hours?.summary?.symbol_code
    const kind = kindFromMetSymbol(sym)
    const precip =
      entry.data.next_1_hours?.details?.precipitation_amount ??
      (entry.data.next_6_hours?.details?.precipitation_amount ?? 0) / 6
    const pop = precip > 0 ? Math.min(95, Math.max(45, Math.round(40 + precip * 15))) : popBaseline(kind)

    if (!hourlyByDate[dIso]) hourlyByDate[dIso] = {}
    hourlyByDate[dIso][hr] = {
      temp: Math.round(temp),
      kind,
      pop,
      feels: apparentTemperature(temp, hum, windKmh),
      wind: windLevel(windKmh),
      precip: Math.max(0, precip),
      precipType: precipTypeFor(kind, Math.max(0, precip)),
    }

    const bucket = dayBuckets.get(dIso) ?? {
      temps: [],
      hums: [],
      winds: [],
      precips: [],
      kinds: [],
    }
    bucket.temps.push(temp)
    bucket.hums.push(hum)
    bucket.winds.push(windKmh)
    bucket.precips.push(Math.max(0, precip))
    bucket.kinds.push(kind)
    dayBuckets.set(dIso, bucket)
  }

  const days: Record<string, WeatherDay> = {}
  for (const [iso, b] of dayBuckets.entries()) {
    const high = Math.round(Math.max(...b.temps))
    const low = Math.round(Math.min(...b.temps))
    const midKind = b.kinds[Math.floor(b.kinds.length / 2)] ?? 'cloudy'
    const totalPrecip = Math.round(b.precips.reduce((a, c) => a + c, 0) * 10) / 10
    const avgHum = Math.round(b.hums.reduce((a, c) => a + c, 0) / b.hums.length)
    const maxWind = Math.max(...b.winds)
    days[iso] = {
      iso,
      kind: midKind,
      text: WEATHER_TEXT[midKind],
      high,
      low,
      humidity: avgHum,
      wind: windLevel(maxWind),
      pop: totalPrecip > 0 ? Math.min(95, Math.max(50, Math.round(45 + totalPrecip * 10))) : popBaseline(midKind),
      precip: totalPrecip,
      precipType: precipTypeFor(midKind, totalPrecip),
      hourly: hourlyByDate[iso] ?? {},
    }
  }

  const first = series[0]
  const fDet = first.data.instant?.details
  const fTemp = fDet?.air_temperature ?? 15
  const fHum = Math.round(fDet?.relative_humidity ?? 60)
  const fWindKmh = (fDet?.wind_speed ?? 0) * 3.6
  const fKind = kindFromMetSymbol(
    first.data.next_1_hours?.summary?.symbol_code ??
      first.data.next_6_hours?.summary?.symbol_code,
  )
  const fPrecip = first.data.next_1_hours?.details?.precipitation_amount ?? 0
  const nowH = new Date().getHours()

  const current: CurrentWeather = {
    temp: Math.round(fTemp),
    kind: fKind,
    pop: fPrecip > 0 ? 75 : popBaseline(fKind),
    humidity: fHum,
    wind: windLevel(fWindKmh),
    isDay: nowH >= 6 && nowH < 18,
    precip: fPrecip,
    precipType: precipTypeFor(fKind, fPrecip),
    feels: apparentTemperature(fTemp, fHum, fWindKmh),
    windDir: windDirectionText(fDet?.wind_from_direction),
    windSpeed: Math.round(fWindKmh),
    pressure:
      typeof fDet?.air_pressure_at_sea_level === 'number'
        ? Math.round(fDet.air_pressure_at_sea_level)
        : undefined,
    cloudCover:
      typeof fDet?.cloud_area_fraction === 'number'
        ? Math.round(fDet.cloud_area_fraction)
        : undefined,
  }

  const obs = raw.properties?.meta?.updated_at
    ? Date.parse(raw.properties.meta.updated_at)
    : Date.now()

  return {
    current,
    days,
    observedAt: Number.isFinite(obs) ? obs : Date.now(),
    updatedAt: Date.now(),
    source: 'MET Norway',
    locationKey: weatherLocationKey(location),
  }
}

// ---------------------------------------------------------------------------
// 3. OpenWeather（免费 2.5 API，自备免费 Key）
// ---------------------------------------------------------------------------

function kindFromOpenWeatherId(id?: number): WeatherKind {
  if (!id) return 'cloudy'
  if (id >= 200 && id < 300) return 'thunderstorm'
  if (id >= 300 && id < 400) return 'lightRain'
  if (id === 500 || id === 520) return 'lightRain'
  if (id === 501 || id === 521) return 'moderateRain'
  if (id === 502 || id === 503 || id === 522) return 'heavyRain'
  if (id === 504 || id === 531) return 'rainstorm'
  if (id === 511 || id === 611 || id === 612 || id === 615 || id === 616) return 'sleet'
  if (id === 600 || id === 620) return 'lightSnow'
  if (id === 601 || id === 621) return 'moderateSnow'
  if (id === 602 || id === 622) return 'heavySnow'
  if (id === 701 || id === 741) return 'fog'
  if (id === 721) return 'haze'
  if (id === 731 || id === 751 || id === 761) return 'dust'
  if (id === 800) return 'sunny'
  if (id === 801 || id === 802) return 'partly'
  if (id === 803) return 'cloudy'
  return 'overcast'
}

interface OpenWeatherNowResp {
  dt: number
  weather?: { id: number }[]
  main?: { temp: number; feels_like: number; humidity: number; pressure: number }
  visibility?: number
  wind?: { speed: number; deg?: number }
  clouds?: { all: number }
  rain?: { '1h'?: number }
  sys?: { sunrise?: number; sunset?: number }
}

interface OpenWeatherForecastResp {
  list?: {
    dt: number
    weather?: { id: number }[]
    main?: { temp: number; temp_min: number; temp_max: number; feels_like: number; humidity: number }
    wind?: { speed: number; deg?: number }
    pop?: number
    rain?: { '3h'?: number }
  }[]
}

function formatEpochHHmm(epochSec?: number): string | undefined {
  if (!epochSec || !Number.isFinite(epochSec)) return undefined
  const d = new Date(epochSec * 1000)
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

async function fetchOpenWeather(
  location: WeatherLocation,
  apiKey: string,
  signal?: AbortSignal,
): Promise<ForecastData> {
  if (!apiKey.trim()) {
    throw new Error('请先在天气源设置中填入 OpenWeather API Key')
  }
  const common = `lat=${location.lat.toFixed(4)}&lon=${location.lon.toFixed(
    4,
  )}&appid=${encodeURIComponent(apiKey.trim())}&units=metric&lang=zh_cn`

  const [nowRes, fcRes] = await Promise.all([
    fetch(`https://api.openweathermap.org/data/2.5/weather?${common}`, { signal }),
    fetch(`https://api.openweathermap.org/data/2.5/forecast?${common}`, { signal }),
  ])
  if (!nowRes.ok) throw new Error(`OpenWeather 返回 ${nowRes.status}，请检查 API Key`)
  if (!fcRes.ok) throw new Error(`OpenWeather 预报返回 ${fcRes.status}`)

  const nowData = (await nowRes.json()) as OpenWeatherNowResp
  const fcData = (await fcRes.json()) as OpenWeatherForecastResp

  const hourlyByDate: Record<string, Record<number, HourWeather>> = {}
  const dayBuckets = new Map<
    string,
    { temps: number[]; hums: number[]; winds: number[]; pops: number[]; precips: number[]; kinds: WeatherKind[] }
  >()

  for (const item of fcData.list ?? []) {
    const dt = new Date(item.dt * 1000)
    const iso = isoDateLocal(dt)
    const hr = dt.getHours()
    const temp = item.main?.temp ?? 15
    const hum = Math.round(item.main?.humidity ?? 60)
    const windKmh = (item.wind?.speed ?? 0) * 3.6
    const kind = kindFromOpenWeatherId(item.weather?.[0]?.id)
    const pop = Math.round((item.pop ?? 0) * 100)
    const precip = item.rain?.['3h'] ?? 0

    if (!hourlyByDate[iso]) hourlyByDate[iso] = {}
    hourlyByDate[iso][hr] = {
      temp: Math.round(temp),
      kind,
      pop,
      feels: Math.round(item.main?.feels_like ?? apparentTemperature(temp, hum, windKmh)),
      wind: windLevel(windKmh),
      precip,
      precipType: precipTypeFor(kind, precip),
    }

    const b = dayBuckets.get(iso) ?? {
      temps: [],
      hums: [],
      winds: [],
      pops: [],
      precips: [],
      kinds: [],
    }
    b.temps.push(temp)
    b.hums.push(hum)
    b.winds.push(windKmh)
    b.pops.push(pop)
    b.precips.push(precip)
    b.kinds.push(kind)
    dayBuckets.set(iso, b)
  }

  const todayIso = isoDateLocal(new Date())
  const days: Record<string, WeatherDay> = {}
  for (const [iso, b] of dayBuckets.entries()) {
    const midKind = b.kinds[Math.floor(b.kinds.length / 2)] ?? 'cloudy'
    const totalPrecip = Math.round(b.precips.reduce((a, c) => a + c, 0) * 10) / 10
    days[iso] = {
      iso,
      kind: midKind,
      text: WEATHER_TEXT[midKind],
      high: Math.round(Math.max(...b.temps)),
      low: Math.round(Math.min(...b.temps)),
      humidity: Math.round(b.hums.reduce((a, c) => a + c, 0) / b.hums.length),
      wind: windLevel(Math.max(...b.winds)),
      pop: Math.max(...b.pops),
      precip: totalPrecip,
      precipType: precipTypeFor(midKind, totalPrecip),
      sunrise: iso === todayIso ? formatEpochHHmm(nowData.sys?.sunrise) : undefined,
      sunset: iso === todayIso ? formatEpochHHmm(nowData.sys?.sunset) : undefined,
      hourly: hourlyByDate[iso] ?? {},
    }
  }

  const curKind = kindFromOpenWeatherId(nowData.weather?.[0]?.id)
  const curWindKmh = (nowData.wind?.speed ?? 0) * 3.6
  const curPrecip = nowData.rain?.['1h'] ?? 0
  const nowH = new Date().getHours()

  const current: CurrentWeather = {
    temp: Math.round(nowData.main?.temp ?? 15),
    kind: curKind,
    pop: days[todayIso]?.pop ?? popBaseline(curKind),
    humidity: Math.round(nowData.main?.humidity ?? 60),
    wind: windLevel(curWindKmh),
    isDay: nowH >= 6 && nowH < 18,
    precip: curPrecip,
    precipType: precipTypeFor(curKind, curPrecip),
    feels:
      typeof nowData.main?.feels_like === 'number'
        ? Math.round(nowData.main.feels_like)
        : undefined,
    windDir: windDirectionText(nowData.wind?.deg),
    windSpeed: Math.round(curWindKmh),
    pressure:
      typeof nowData.main?.pressure === 'number' ? Math.round(nowData.main.pressure) : undefined,
    visibility:
      typeof nowData.visibility === 'number' ? Math.round(nowData.visibility / 1000) : undefined,
    cloudCover:
      typeof nowData.clouds?.all === 'number' ? Math.round(nowData.clouds.all) : undefined,
  }

  return {
    current,
    days,
    observedAt: nowData.dt ? nowData.dt * 1000 : Date.now(),
    updatedAt: Date.now(),
    source: 'OpenWeather',
    locationKey: weatherLocationKey(location),
  }
}

// ---------------------------------------------------------------------------
// 统一入口：根据用户选择的 WeatherSourceId 拉取天气
// ---------------------------------------------------------------------------

export async function fetchWeatherBySource(
  sourceId: WeatherSourceId,
  location: WeatherLocation,
  signal?: AbortSignal,
): Promise<ForecastData> {
  if (sourceId === 'open-meteo-auto') {
    return fetchWeather(location, signal, { sourceLabel: 'Open-Meteo' })
  }
  if (sourceId === 'open-meteo-cma') {
    return fetchWeather(location, signal, {
      model: 'cma_grapes_global',
      sourceLabel: '中国气象局 CMA',
    })
  }
  if (sourceId === 'open-meteo-ecmwf') {
    return fetchWeather(location, signal, {
      model: 'ecmwf_ifs025',
      sourceLabel: '欧洲中心 ECMWF',
    })
  }
  if (sourceId === 'china') {
    return fetchChinaWeather(location, signal)
  }
  if (sourceId === 'met-norway') {
    return fetchMetNorwayWeather(location, signal)
  }
  if (sourceId === 'qweather') {
    const keys = await readWeatherApiKeys()
    if (!keys.qweatherKey || !keys.qweatherHost) {
      throw new Error('请先在天气源设置中填写和风天气 API Host 与 Key')
    }
    return fetchQWeather(location, keys.qweatherKey, signal, keys.qweatherHost)
  }
  if (sourceId === 'openweather') {
    const keys = await readWeatherApiKeys()
    return fetchOpenWeather(location, keys.openWeatherKey, signal)
  }
  return fetchWeather(location, signal)
}
