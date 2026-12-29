import * as Brightness from 'expo-brightness'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AlertTriangle, QrCode, RefreshCw, ShieldAlert } from 'lucide-react-native'
import {
  ActivityIndicator,
  AppState,
  StyleSheet,
  Text,
  View,
  type AppStateStatus,
} from 'react-native'
import { fetchGudongQrCode, type GudongSession } from '../services/gudong'
import { useTheme } from '../state/ThemeProvider'
import type { ThemeColors } from '../theme'
import { PAPER_BODY_FONT } from '../theme/paper'
import { friendlyError } from '../utils/errors'
import { PressableScale } from './PressableScale'
import { QrCodeSvg } from './QrCodeSvg'
import { Sheet } from './ui'

const QR_REFRESH_SECONDS = 30
const TARGET_BRIGHTNESS = 0.8

interface GudongQrSheetProps {
  open: boolean
  onClose: () => void
  session: GudongSession | null
  onSessionUpdate?: (next: GudongSession) => void
}

export function GudongQrSheet({
  open,
  onClose,
  session,
  onSessionUpdate,
}: GudongQrSheetProps) {
  const { colors } = useTheme()
  const styles = useStyles()
  const [qrData, setQrData] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [countdown, setCountdown] = useState(QR_REFRESH_SECONDS)
  const [appActive, setAppActive] = useState(AppState.currentState === 'active')

  const savedBrightnessRef = useRef<number | null>(null)
  const sessionRef = useRef(session)
  useEffect(() => {
    sessionRef.current = session
  }, [session])

  const boostBrightness = useCallback(async () => {
    try {
      if (savedBrightnessRef.current === null) {
        const cur = await Brightness.getBrightnessAsync()
        savedBrightnessRef.current = cur
      }
      if (savedBrightnessRef.current < TARGET_BRIGHTNESS) {
        await Brightness.setBrightnessAsync(TARGET_BRIGHTNESS)
      }
    } catch {
      /* 忽略部分设备亮度调节受限 */
    }
  }, [])

  const restoreBrightness = useCallback(async () => {
    const prev = savedBrightnessRef.current
    savedBrightnessRef.current = null
    if (prev === null) return
    try {
      await Brightness.setBrightnessAsync(prev)
    } catch {
      /* 忽略恢复异常 */
    }
  }, [])

  const loadQr = useCallback(async () => {
    const current = sessionRef.current
    if (!current) return
    setLoading(true)
    setError(null)
    try {
      const res = await fetchGudongQrCode(current)
      setQrData(res.qrData)
      setCountdown(QR_REFRESH_SECONDS)
      if (res.session !== current) onSessionUpdate?.(res.session)
    } catch (e) {
      setQrData('')
      setError(friendlyError(e, '获取动态门禁二维码失败'))
    } finally {
      setLoading(false)
    }
  }, [onSessionUpdate])

  useEffect(() => {
    const sub = AppState.addEventListener('change', (nextState: AppStateStatus) => {
      const isNowActive = nextState === 'active'
      setAppActive(isNowActive)
      if (!isNowActive) {
        // 切后台立即清空内存二维码并恢复亮度，避免凭证滞留
        setQrData('')
        void restoreBrightness()
      }
    })
    return () => sub.remove()
  }, [restoreBrightness])

  useEffect(() => {
    if (!open || !appActive) {
      const timer = setTimeout(() => {
        setQrData('')
        setError(null)
      }, 0)
      void restoreBrightness()
      return () => clearTimeout(timer)
    }

    void boostBrightness()
    const initTimer = setTimeout(() => {
      void loadQr()
    }, 0)
    return () => {
      clearTimeout(initTimer)
      void restoreBrightness()
    }
  }, [open, appActive, boostBrightness, restoreBrightness, loadQr])

  useEffect(() => {
    if (!open || !appActive || !qrData || loading) return undefined
    const timer = setInterval(() => {
      setCountdown((prev) => {
        if (prev <= 1) {
          void loadQr()
          return QR_REFRESH_SECONDS
        }
        return prev - 1
      })
    }, 1000)
    return () => clearInterval(timer)
  }, [open, appActive, qrData, loading, loadQr])

  return (
    <Sheet visible={open} onClose={onClose} title="动态门禁二维码">
      <View style={styles.wrap}>
        <View style={styles.banner}>
          <QrCode size={15} color={colors.indigo} />
          <Text style={styles.bannerText}>
            对准门禁扫码区即可通行 · 纠错等级 H · 每 30 秒自动刷新
          </Text>
        </View>

        <View style={styles.stage}>
          {loading ? (
            <View style={styles.placeholder}>
              <ActivityIndicator size="large" color={colors.indigo} />
              <Text style={styles.hint}>正在获取实时动态码…</Text>
            </View>
          ) : error ? (
            <View style={styles.placeholder}>
              <AlertTriangle size={28} color={colors.red} />
              <Text style={styles.errorText}>{error}</Text>
              <PressableScale onPress={() => void loadQr()} style={styles.retryBtn}>
                <RefreshCw size={14} color={colors.onAccent} />
                <Text style={styles.retryBtnText}>重试获取</Text>
              </PressableScale>
            </View>
          ) : qrData ? (
            <>
              <QrCodeSvg value={qrData} size={232} ecl="H" quietZone={3} />
              <Text style={styles.countdown}>
                {countdown}s 后自动刷新 · 已临时提亮屏幕
              </Text>
            </>
          ) : null}
        </View>

        <View style={styles.warnBox}>
          <ShieldAlert size={14} color={colors.amber} />
          <Text style={styles.warnText}>
            动态码与本人身份凭证绑定，切后台会自动失效；请勿截屏或转发给他人代开。
          </Text>
        </View>

        <PressableScale
          onPress={() => void loadQr()}
          disabled={loading}
          style={[styles.primaryBtn, loading && { opacity: 0.6 }]}
        >
          <RefreshCw size={15} color={colors.onAccent} />
          <Text style={styles.primaryBtnText}>立即刷新动态码</Text>
        </PressableScale>
      </View>
    </Sheet>
  )
}

function createStyles(c: ThemeColors) {
  return StyleSheet.create({
    wrap: { gap: 12, paddingBottom: 10 },
    banner: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      paddingHorizontal: 12,
      paddingVertical: 9,
      borderRadius: 14,
      backgroundColor: c.indigoSoft,
    },
    bannerText: {
      flex: 1,
      fontSize: 12,
      fontWeight: '600',
      color: c.indigo,
      fontFamily: PAPER_BODY_FONT,
    },
    stage: {
      alignItems: 'center',
      justifyContent: 'center',
      paddingVertical: 18,
      paddingHorizontal: 16,
      borderRadius: 24,
      backgroundColor: c.surface,
      borderWidth: 1,
      borderColor: c.line,
      minHeight: 292,
      gap: 12,
    },
    placeholder: {
      alignItems: 'center',
      justifyContent: 'center',
      gap: 10,
      paddingVertical: 24,
    },
    hint: {
      fontSize: 13,
      color: c.subtle,
      fontFamily: PAPER_BODY_FONT,
    },
    errorText: {
      fontSize: 13,
      color: c.red,
      textAlign: 'center',
      lineHeight: 19,
    },
    countdown: {
      fontSize: 12,
      color: c.subtle,
      fontFamily: PAPER_BODY_FONT,
    },
    warnBox: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 7,
      paddingHorizontal: 12,
      paddingVertical: 9,
      borderRadius: 14,
      backgroundColor: c.amber + '16',
    },
    warnText: {
      flex: 1,
      fontSize: 11.5,
      lineHeight: 17,
      color: c.muted,
      fontFamily: PAPER_BODY_FONT,
    },
    retryBtn: {
      height: 38,
      borderRadius: 999,
      backgroundColor: c.indigo,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      paddingHorizontal: 16,
    },
    retryBtnText: {
      fontSize: 13,
      fontWeight: '700',
      color: c.onAccent,
    },
    primaryBtn: {
      height: 46,
      borderRadius: 999,
      backgroundColor: c.indigo,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 7,
    },
    primaryBtnText: {
      fontSize: 14,
      fontWeight: '700',
      color: c.onAccent,
      fontFamily: PAPER_BODY_FONT,
    },
  })
}

function useStyles() {
  const { colors } = useTheme()
  return useMemo(() => createStyles(colors), [colors])
}
