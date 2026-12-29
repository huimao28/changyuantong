import { useMemo } from 'react'
import { View } from 'react-native'
import Svg, { Path, Rect } from 'react-native-svg'
import QRCode from 'qrcode'

interface QrCodeSvgProps {
  value: string
  size?: number
  color?: string
  backgroundColor?: string
  quietZone?: number
  ecl?: 'L' | 'M' | 'Q' | 'H'
}

export function QrCodeSvg({
  value,
  size = 216,
  color = '#111827',
  backgroundColor = '#FFFFFF',
  quietZone = 2,
  ecl = 'M',
}: QrCodeSvgProps) {
  const { path, viewBoxSize } = useMemo(() => {
    if (!value) return { path: '', viewBoxSize: 1 }
    const qr = QRCode.create(value, { errorCorrectionLevel: ecl })
    const count = qr.modules.size
    const data = qr.modules.data
    const parts: string[] = []
    for (let y = 0; y < count; y++) {
      for (let x = 0; x < count; x++) {
        if (data[y * count + x]) {
          parts.push(`M${x + quietZone},${y + quietZone}h1v1h-1z`)
        }
      }
    }
    return {
      path: parts.join(''),
      viewBoxSize: count + quietZone * 2,
    }
  }, [value, quietZone, ecl])

  if (!value) return null

  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: 16,
        overflow: 'hidden',
        backgroundColor,
      }}
    >
      <Svg width={size} height={size} viewBox={`0 0 ${viewBoxSize} ${viewBoxSize}`}>
        <Rect width={viewBoxSize} height={viewBoxSize} fill={backgroundColor} />
        <Path d={path} fill={color} />
      </Svg>
    </View>
  )
}
