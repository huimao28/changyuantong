import type { WeatherLocation } from '../types'

/** 天气固定定位到常德学院（湖南省常德市武陵区高泗路 806 号）。 */
export const SCHOOL_LOCATION: WeatherLocation = {
  id: 'changdecollege',
  name: '常德学院',
  city: '常德市',
  province: '湖南省',
  lat: 29.0642,
  lon: 111.7185,
  source: 'default',
}

export const DEFAULT_LOCATION = SCHOOL_LOCATION
