import type {
  AirQualityData,
  CurrentWeather,
  HourWeather,
  MinutelyPrecip,
  PrecipType,
  WeatherDay,
  WeatherKind,
  WeatherLocation,
} from '../types'

export const WEATHER_TEXT: Record<WeatherKind, string> = {
  sunny: '晴',
  partly: '多云',
  cloudy: '多云',
  overcast: '阴',
  lightRain: '小雨',
  moderateRain: '中雨',
  heavyRain: '大雨',
  rainstorm: '暴雨',
  thunderstorm: '雷阵雨',
  lightSnow: '小雪',
  moderateSnow: '中雪',
  heavySnow: '大雪',
  sleet: '雨夹雪',
  fog: '雾',
  haze: '霾',
  dust: '扬沙',
}

export const RAIN_KINDS: WeatherKind[] = [
  'lightRain',
  'moderateRain',
  'heavyRain',
  'rainstorm',
  'thunderstorm',
  'sleet',
]

export const SNOW_KINDS: WeatherKind[] = [
  'lightSnow',
  'moderateSnow',
  'heavySnow',
  'sleet',
]

export function isRainKind(kind: WeatherKind): boolean {
  return RAIN_KINDS.includes(kind)
}

export function isSnowKind(kind: WeatherKind): boolean {
  return SNOW_KINDS.includes(kind)
}

export function precipTypeFor(
  kind: WeatherKind,
  amount: number,
): PrecipType {
  if (amount <= 0) return 'none'
  if (kind === 'sleet') return 'sleet'
  if (isSnowKind(kind)) return 'snow'
  return 'rain'
}

export function precipLabel(kind: WeatherKind): string {
  if (kind === 'sleet') return '雨雪'
  if (kind === 'lightSnow' || kind === 'moderateSnow' || kind === 'heavySnow') {
    return '降雪'
  }
  if (isRainKind(kind)) return '降雨'
  return '降水'
}

export function kindFromWmo(code: number): WeatherKind {
  if (code === 0) return 'sunny'
  if (code === 1) return 'partly'
  if (code === 2) return 'cloudy'
  if (code === 3) return 'overcast'
  if (code === 45 || code === 48) return 'fog'
  if (code >= 51 && code <= 57) return 'lightRain'
  if (code === 61 || code === 80) return 'lightRain'
  if (code === 63 || code === 81) return 'moderateRain'
  if (code === 65 || code === 82) return 'heavyRain'
  if (code === 66 || code === 67) return 'sleet'
  if (code === 71 || code === 77 || code === 85) return 'lightSnow'
  if (code === 73) return 'moderateSnow'
  if (code === 75 || code === 86) return 'heavySnow'
  if (code >= 95) return 'thunderstorm'
  if (code >= 30 && code <= 35) return 'dust'
  return 'cloudy'
}

export function windLevel(kmh: number): string {
  const limits = [1, 5, 11, 19, 28, 38, 49, 61, 74, 88, 102, 117]
  const level = limits.findIndex((limit) => kmh <= limit)
  return `${level === -1 ? 12 : level + 1}级`
}

/**
 * 体感温度（澳大利亚气象局 Apparent Temperature 公式）：
 * 综合气温、湿度（水汽压）与风速，比单纯气温更接近人体感受。
 */
export function apparentTemperature(
  tempC: number,
  humidity: number,
  windKmh: number,
): number {
  const rh = Math.max(1, Math.min(100, humidity))
  const vapourPressure =
    (rh / 100) * 6.105 * Math.exp((17.27 * tempC) / (237.7 + tempC))
  const windMs = Math.max(0, windKmh) / 3.6
  return Math.round(
    tempC + 0.33 * vapourPressure - 0.7 * windMs - 4,
  )
}

const POP_BASE: Record<WeatherKind, number> = {
  sunny: 4,
  partly: 14,
  cloudy: 24,
  overcast: 42,
  lightRain: 68,
  moderateRain: 78,
  heavyRain: 86,
  rainstorm: 92,
  thunderstorm: 88,
  lightSnow: 62,
  moderateSnow: 72,
  heavySnow: 84,
  sleet: 76,
  fog: 30,
  haze: 18,
  dust: 10,
}

export function popBaseline(kind: WeatherKind): number {
  return POP_BASE[kind]
}

function clampPop(value: number): number {
  return Math.max(0, Math.min(95, Math.round(value)))
}

export function windDirectionText(degree?: number): string {
  if (degree === undefined || !Number.isFinite(degree)) return ''
  const dirs = ['北风', '东北风', '东风', '东南风', '南风', '西南风', '西风', '西北风']
  const idx = Math.round(((degree % 360) + 360) % 360 / 45) % 8
  return dirs[idx]
}

function extractHHmm(iso?: string): string | undefined {
  if (!iso) return undefined
  const match = iso.match(/T(\d{2}:\d{2})/)
  if (match) return match[1]
  const plain = iso.match(/^(\d{2}:\d{2})/)
  return plain ? plain[1] : undefined
}

interface OpenMeteoResponse {
  current?: {
    time: string
    temperature_2m: number
    apparent_temperature?: number
    relative_humidity_2m: number
    weather_code: number
    wind_speed_10m: number
    wind_direction_10m?: number
    surface_pressure?: number
    cloud_cover?: number
    is_day: number
    precipitation?: number
  }
  hourly?: {
    time: string[]
    temperature_2m: number[]
    relative_humidity_2m: number[]
    weather_code: number[]
    precipitation_probability: number[]
    precipitation?: number[]
    wind_speed_10m: number[]
    uv_index?: number[]
  }
  daily?: {
    time: string[]
    weather_code: number[]
    temperature_2m_max: number[]
    temperature_2m_min: number[]
    precipitation_probability_max: number[]
    precipitation_sum?: number[]
    wind_speed_10m_max: number[]
    sunrise?: string[]
    sunset?: string[]
    uv_index_max?: number[]
  }
}

export interface ForecastData {
  current: CurrentWeather
  days: Record<string, WeatherDay>
  /** 数据源观测/发布时间（epoch 毫秒） */
  observedAt?: number
  /** 分钟级降水（未来 2 小时） */
  minutely?: MinutelyPrecip[]
  minutelySummary?: string
  updatedAt: number
  source: string
  sourceId?: string
  locationKey: string
}

export function weatherLocationKey(location: WeatherLocation): string {
  return `${location.lat.toFixed(3)},${location.lon.toFixed(3)}`
}

export async function fetchWeather(
  location: WeatherLocation,
  signal?: AbortSignal,
  options?: { model?: string; sourceLabel?: string },
): Promise<ForecastData> {
  const params = new URLSearchParams({
    latitude: location.lat.toFixed(4),
    longitude: location.lon.toFixed(4),
    current:
      'temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m,wind_direction_10m,surface_pressure,cloud_cover,is_day,precipitation',
    hourly:
      'temperature_2m,relative_humidity_2m,weather_code,precipitation_probability,precipitation,wind_speed_10m,uv_index',
    daily:
      'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum,wind_speed_10m_max,sunrise,sunset,uv_index_max',
    timezone: 'auto',
    forecast_days: '16',
  })
  if (options?.model) {
    params.set('models', options.model)
  }
  const res = await fetch(`https://api.open-meteo.com/v1/forecast?${params}`, {
    signal,
  })
  if (!res.ok) throw new Error(`天气服务返回 ${res.status}`)
  const raw = (await res.json()) as OpenMeteoResponse
  if (!raw.daily || !raw.hourly || !raw.current) {
    throw new Error('天气服务数据不完整')
  }

  const hourly = raw.hourly
  const dailyStats = new Map<
    string,
    { tempSum: number; humiditySum: number; count: number }
  >()
  const hourlyByDate: Record<string, Record<number, HourWeather>> = {}
  const hourlyUvByDate: Record<string, Record<number, number>> = {}

  hourly.time.forEach((time, i) => {
    const [datePart, timePart] = time.split('T')
    const hour = Number(timePart?.slice(0, 2) ?? 0)
    const rawTemp = hourly.temperature_2m[i]
    const temp = Math.round(rawTemp)
    const kind = kindFromWmo(hourly.weather_code[i])
    const pop = clampPop(hourly.precipitation_probability?.[i] ?? POP_BASE[kind])
    const humidity = Math.round(hourly.relative_humidity_2m?.[i] ?? 60)
    const windKmh = hourly.wind_speed_10m?.[i] ?? 0
    const amount = Math.max(0, hourly.precipitation?.[i] ?? 0)
    if (!hourlyByDate[datePart]) hourlyByDate[datePart] = {}
    hourlyByDate[datePart][hour] = {
      temp,
      kind,
      pop,
      feels: apparentTemperature(rawTemp, humidity, windKmh),
      wind: windLevel(windKmh),
      precip: amount,
      precipType: precipTypeFor(kind, amount),
    }
    if (typeof hourly.uv_index?.[i] === 'number' && Number.isFinite(hourly.uv_index[i])) {
      if (!hourlyUvByDate[datePart]) hourlyUvByDate[datePart] = {}
      hourlyUvByDate[datePart][hour] = Math.round(hourly.uv_index[i] * 10) / 10
    }

    const stats = dailyStats.get(datePart) ?? {
      tempSum: 0,
      humiditySum: 0,
      count: 0,
    }
    stats.tempSum += hourly.temperature_2m[i]
    stats.humiditySum += hourly.relative_humidity_2m?.[i] ?? 60
    stats.count += 1
    dailyStats.set(datePart, stats)
  })

  const days: Record<string, WeatherDay> = {}
  raw.daily.time.forEach((iso, i) => {
    const kind = kindFromWmo(raw.daily!.weather_code[i])
    const hourlyMap = hourlyByDate[iso] ?? {}
    const stats = dailyStats.get(iso)
    const hourlyPop = Object.values(hourlyMap).map((h) => h.pop)
    const amount = Math.max(0, raw.daily!.precipitation_sum?.[i] ?? 0)
    const uvMax = raw.daily!.uv_index_max?.[i]
    days[iso] = {
      iso,
      kind,
      text: WEATHER_TEXT[kind],
      high: Math.round(raw.daily!.temperature_2m_max[i]),
      low: Math.round(raw.daily!.temperature_2m_min[i]),
      humidity: stats ? Math.round(stats.humiditySum / stats.count) : 60,
      wind: windLevel(raw.daily!.wind_speed_10m_max[i] ?? 0),
      pop: clampPop(
        hourlyPop.length
          ? Math.max(...hourlyPop)
          : raw.daily!.precipitation_probability_max[i] ?? POP_BASE[kind],
      ),
      precip: amount,
      precipType: precipTypeFor(kind, amount),
      sunrise: extractHHmm(raw.daily!.sunrise?.[i]),
      sunset: extractHHmm(raw.daily!.sunset?.[i]),
      uvIndex: typeof uvMax === 'number' && Number.isFinite(uvMax) ? Math.round(uvMax) : undefined,
      hourly: hourlyMap,
    }
  })

  const currentDate = raw.current.time.slice(0, 10)
  const currentHour = Number(raw.current.time.slice(11, 13))
  const currentMap = days[currentDate]?.hourly[currentHour]
  const currentKind = kindFromWmo(raw.current.weather_code)
  const currentAmount = Math.max(0, raw.current.precipitation ?? 0)
  const rawTemp = raw.current.temperature_2m
  const rawHumidity = Math.round(raw.current.relative_humidity_2m)
  const rawWind = raw.current.wind_speed_10m
  const feels =
    typeof raw.current.apparent_temperature === 'number' &&
    Number.isFinite(raw.current.apparent_temperature)
      ? Math.round(raw.current.apparent_temperature)
      : apparentTemperature(rawTemp, rawHumidity, rawWind)

  // Magnus 公式估算露点温度
  const rhClamped = Math.max(1, Math.min(100, rawHumidity))
  const gamma = Math.log(rhClamped / 100) + (17.27 * rawTemp) / (237.7 + rawTemp)
  const dewPoint = Math.round((237.7 * gamma) / (17.27 - gamma))

  const current: CurrentWeather = {
    temp: Math.round(rawTemp),
    kind: currentKind,
    pop: currentMap?.pop ?? POP_BASE[currentKind],
    humidity: rawHumidity,
    wind: windLevel(rawWind),
    isDay: raw.current.is_day === 1,
    precip: currentAmount,
    precipType: precipTypeFor(currentKind, currentAmount),
    feels,
    windDir: windDirectionText(raw.current.wind_direction_10m),
    windSpeed: Math.round(rawWind),
    pressure:
      typeof raw.current.surface_pressure === 'number' &&
      Number.isFinite(raw.current.surface_pressure)
        ? Math.round(raw.current.surface_pressure)
        : undefined,
    cloudCover:
      typeof raw.current.cloud_cover === 'number' &&
      Number.isFinite(raw.current.cloud_cover)
        ? Math.round(raw.current.cloud_cover)
        : undefined,
    uvIndex: hourlyUvByDate[currentDate]?.[currentHour] ?? days[currentDate]?.uvIndex,
    dewPoint,
  }

  return {
    current,
    days,
    observedAt: Date.parse(raw.current.time),
    updatedAt: Date.now(),
    source: options?.sourceLabel || 'Open-Meteo',
    locationKey: weatherLocationKey(location),
  }
}

interface OpenMeteoAirQualityResponse {
  current?: {
    us_aqi?: number
    european_aqi?: number
    pm2_5?: number
    pm10?: number
    nitrogen_dioxide?: number
    ozone?: number
    sulphur_dioxide?: number
    carbon_monoxide?: number
  }
}

/** 免费拉取实时空气质量（AQI + 六项污染物），用于天气详情页空气质量卡片 */
export async function fetchAirQuality(
  location: WeatherLocation,
  signal?: AbortSignal,
): Promise<AirQualityData | null> {
  try {
    const params = new URLSearchParams({
      latitude: location.lat.toFixed(4),
      longitude: location.lon.toFixed(4),
      current:
        'us_aqi,european_aqi,pm2_5,pm10,nitrogen_dioxide,ozone,sulphur_dioxide,carbon_monoxide',
      timezone: 'auto',
    })
    const res = await fetch(
      `https://air-quality-api.open-meteo.com/v1/air-quality?${params}`,
      { signal },
    )
    if (!res.ok) return null
    const raw = (await res.json()) as OpenMeteoAirQualityResponse
    const cur = raw.current
    if (!cur) return null
    const aqiRaw = cur.us_aqi ?? cur.european_aqi
    if (typeof aqiRaw !== 'number' || !Number.isFinite(aqiRaw)) return null
    return {
      aqi: Math.round(aqiRaw),
      pm25: typeof cur.pm2_5 === 'number' ? Math.round(cur.pm2_5) : undefined,
      pm10: typeof cur.pm10 === 'number' ? Math.round(cur.pm10) : undefined,
      no2: typeof cur.nitrogen_dioxide === 'number' ? Math.round(cur.nitrogen_dioxide) : undefined,
      o3: typeof cur.ozone === 'number' ? Math.round(cur.ozone) : undefined,
      so2: typeof cur.sulphur_dioxide === 'number' ? Math.round(cur.sulphur_dioxide) : undefined,
      co:
        typeof cur.carbon_monoxide === 'number'
          ? Math.round((cur.carbon_monoxide / 1000) * 10) / 10
          : undefined,
      updatedAt: Date.now(),
    }
  } catch {
    return null
  }
}