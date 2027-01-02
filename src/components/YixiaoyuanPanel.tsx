import AsyncStorage from '@react-native-async-storage/async-storage'
import { Flame, LogOut, Play, ReceiptText, RefreshCw, Square, Wallet } from 'lucide-react-native'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ActivityIndicator, Image, StyleSheet, Text, TextInput, View } from 'react-native'
import { appAlert } from './AppDialog'
import { GlassSurface } from './PaperUI'
import { PressableScale } from './PressableScale'
import { showToast } from './Toast'
import {
  clearYixiaoyuanSession,
  controlYixiaoyuanWater,
  fetchYixiaoyuanRecords,
  fetchYixiaoyuanWaterInfo,
  loginYixiaoyuanWithCode,
  maskYixiaoyuanPhone,
  readYixiaoyuanSession,
  sendYixiaoyuanLoginCode,
  YixiaoyuanAuthError,
  YixiaoyuanCaptchaRequiredError,
  type YixiaoyuanCaptchaChallenge,
  type YixiaoyuanPendingLogin,
  type YixiaoyuanRecord,
  type YixiaoyuanSession,
  type YixiaoyuanWaterInfo,
} from '../services/yixiaoyuan'
import { useTheme } from '../state/ThemeProvider'
import type { ThemeColors } from '../theme'
import { PAPER_BODY_FONT, PAPER_SERIF_FONT } from '../theme/paper'

const DEVICE_NUM_KEY = 'cyt.yixiaoyuan.deviceNum.v1'

export function YixiaoyuanPanel({ onOpenApp }: { onOpenApp: () => void }) {
  const { colors } = useTheme()
  const styles = useStyles()
  const [session, setSession] = useState<YixiaoyuanSession | null>(null)
  const [loading, setLoading] = useState(true)
  const [phone, setPhone] = useState('')
  const [code, setCode] = useState('')
  const [pending, setPending] = useState<YixiaoyuanPendingLogin | null>(null)
  const [sending, setSending] = useState(false)
  const [loggingIn, setLoggingIn] = useState(false)
  const [countdown, setCountdown] = useState(0)
  const [captcha, setCaptcha] = useState<YixiaoyuanCaptchaChallenge | null>(null)
  const [captchaValue, setCaptchaValue] = useState('')
  const [deviceNum, setDeviceNum] = useState('')
  const [info, setInfo] = useState<YixiaoyuanWaterInfo | null>(null)
  const [records, setRecords] = useState<YixiaoyuanRecord[]>([])
  const [busy, setBusy] = useState<'info' | 'start' | 'stop' | 'records' | null>(null)
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null)

  useEffect(() => {
    let active = true
    void Promise.all([readYixiaoyuanSession(), AsyncStorage.getItem(DEVICE_NUM_KEY)]).then(
      ([saved, savedDevice]) => {
        if (!active) return
        setSession(saved)
        if (saved) setPhone(saved.phone)
        if (savedDevice) setDeviceNum(savedDevice)
        setLoading(false)
      },
    )
    return () => {
      active = false
      if (timerRef.current) clearInterval(timerRef.current)
    }
  }, [])

  const startCountdown = useCallback(() => {
    setCountdown(60)
    if (timerRef.current) clearInterval(timerRef.current)
    timerRef.current = setInterval(() => {
      setCountdown((prev) => {
        if (prev <= 1) {
          if (timerRef.current) clearInterval(timerRef.current)
          return 0
        }
        return prev - 1
      })
    }, 1000)
  }, [])

  const handleSendCode = useCallback(async () => {
    if (sending || countdown > 0) return
    setSending(true)
    try {
      const next = await sendYixiaoyuanLoginCode(
        phone,
        captcha ? { challenge: captcha, value: captchaValue } : undefined,
      )
      setCaptcha(null)
      setCaptchaValue('')
      setPending(next)
      setCode('')
      startCountdown()
      showToast('验证码已发送，请查收短信')
    } catch (err) {
      if (err instanceof YixiaoyuanCaptchaRequiredError) {
        setCaptcha(err.challenge)
        setCaptchaValue('')
        showToast(err.message)
      } else {
        appAlert('发送失败', err instanceof Error ? err.message : '验证码发送失败，请稍后重试。')
      }
    } finally {
      setSending(false)
    }
  }, [captcha, captchaValue, countdown, phone, sending, startCountdown])

  const handleLogin = useCallback(async () => {
    if (loggingIn) return
    if (!pending) {
      appAlert('先获取验证码', '请先点「获取验证码」，收到短信后再填验证码登录。')
      return
    }
    setLoggingIn(true)
    try {
      const next = await loginYixiaoyuanWithCode(pending, code)
      setSession(next)
      setPending(null)
      setCode('')
      showToast('易校园登录成功')
    } catch (err) {
      appAlert('登录失败', err instanceof Error ? err.message : '易校园登录失败，请重试。')
    } finally {
      setLoggingIn(false)
    }
  }, [code, loggingIn, pending])

  const handleLogout = useCallback(() => {
    appAlert('退出易校园', '退出后将清除本机保存的易校园登录状态，可随时重新登录。', [
      { text: '取消', style: 'cancel' },
      {
        text: '退出',
        style: 'destructive',
        onPress: () => {
          void clearYixiaoyuanSession()
          setSession(null)
          setInfo(null)
          setRecords([])
          setPending(null)
        },
      },
    ])
  }, [])

  const runWater = useCallback(
    async (kind: 'info' | 'start' | 'stop' | 'records') => {
      if (!session || busy) return
      setBusy(kind)
      try {
        if (kind === 'records') {
          const result = await fetchYixiaoyuanRecords(session)
          setSession(result.session)
          setRecords(result.records)
          if (!result.records.length) showToast('暂无用水记录')
          return
        }
        const num = deviceNum.trim()
        if (!num) {
          appAlert('请输入水机号', '水机号在热水机屏幕或二维码旁，例如 93388。')
          return
        }
        void AsyncStorage.setItem(DEVICE_NUM_KEY, num).catch(() => undefined)
        if (kind === 'info') {
          const result = await fetchYixiaoyuanWaterInfo(session, num)
          setSession(result.session)
          setInfo(result.info)
        } else {
          const result = await controlYixiaoyuanWater(session, num, kind === 'start')
          setSession(result.session)
          showToast(result.message)
          const refreshed = await fetchYixiaoyuanWaterInfo(result.session, num).catch(
            () => null,
          )
          if (refreshed) {
            setSession(refreshed.session)
            setInfo(refreshed.info)
          }
        }
      } catch (err) {
        if (err instanceof YixiaoyuanAuthError) {
          await clearYixiaoyuanSession()
          setSession(null)
          setInfo(null)
          setRecords([])
        }
        appAlert(
          kind === 'start' ? '开始出水失败' : kind === 'stop' ? '结束出水失败' : '查询失败',
          err instanceof Error ? err.message : '易校园热水请求失败，请稍后重试。',
        )
      } finally {
        setBusy(null)
      }
    },
    [busy, deviceNum, session],
  )

  return (
    <GlassSurface style={styles.card} contentStyle={styles.cardInner}>
      <View style={styles.cardHeader}>
        <View style={[styles.iconBox, { backgroundColor: colors.indigoSoft }]}>
          <Flame size={22} color={colors.indigo} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.cardTitle}>易校园 · 宿舍热水</Text>
          <Text style={styles.cardSub}>
            {session
              ? `已登录 ${maskYixiaoyuanPhone(session.phone)}${session.userName ? ` · ${session.userName}` : ''}`
              : '手机号验证码登录 · 原生查余额与启停出水'}
          </Text>
        </View>
        {session ? (
          <PressableScale onPress={handleLogout} style={styles.logoutBtn}>
            <LogOut size={14} color={colors.red} />
            <Text style={styles.logoutText}>退出</Text>
          </PressableScale>
        ) : null}
      </View>

      {loading ? (
        <View style={styles.loadingRow}>
          <ActivityIndicator size="small" color={colors.indigo} />
          <Text style={styles.muted}>正在读取易校园登录状态…</Text>
        </View>
      ) : !session ? (
        <>
          <Text style={styles.cardDesc}>
            用易校园绑定的手机号登录，验证码只在你点「获取验证码」时发送。登录状态仅加密保存在本机。
          </Text>
          <Text style={styles.fieldLabel}>手机号</Text>
          <TextInput
            value={phone}
            onChangeText={(text) => setPhone(text.replace(/\D/g, '').slice(0, 11))}
            placeholder="易校园绑定的手机号"
            placeholderTextColor={colors.subtle}
            keyboardType="phone-pad"
            autoComplete="tel"
            style={styles.input}
          />
          <Text style={styles.fieldLabel}>短信验证码</Text>
          <View style={styles.codeRow}>
            <TextInput
              value={code}
              onChangeText={(text) => setCode(text.replace(/\D/g, '').slice(0, 8))}
              placeholder="收到短信后填写"
              placeholderTextColor={colors.subtle}
              keyboardType="number-pad"
              autoComplete="sms-otp"
              style={[styles.input, { flex: 1 }]}
            />
            <PressableScale
              onPress={() => void handleSendCode()}
              disabled={sending || countdown > 0}
              style={[
                styles.codeBtn,
                (sending || countdown > 0) && styles.btnDisabled,
              ]}
            >
              {sending ? (
                <ActivityIndicator size="small" color={colors.indigo} />
              ) : (
                <Text style={styles.codeBtnText}>
                  {countdown > 0 ? `${countdown} 秒后重发` : '获取验证码'}
                </Text>
              )}
            </PressableScale>
          </View>
          {captcha ? (
            <>
              <Text style={styles.fieldLabel}>图形验证码（发码频繁时需要）</Text>
              <View style={styles.codeRow}>
                <TextInput
                  value={captchaValue}
                  onChangeText={(text) => setCaptchaValue(text.replace(/[^0-9a-zA-Z]/g, '').slice(0, 8))}
                  placeholder="输入图片里的字符"
                  placeholderTextColor={colors.subtle}
                  keyboardType="default"
                  autoCapitalize="none"
                  autoCorrect={false}
                  style={[styles.input, { flex: 1 }]}
                />
                <Image
                  source={{ uri: captcha.imageDataUri }}
                  style={styles.captchaImage}
                  resizeMode="contain"
                />
              </View>
            </>
          ) : null}
          <PressableScale
            onPress={() => void handleLogin()}
            disabled={loggingIn}
            style={[styles.primaryBtn, loggingIn && styles.btnDisabled]}
          >
            {loggingIn ? (
              <ActivityIndicator size="small" color={colors.onAccent} />
            ) : (
              <Text style={styles.primaryBtnText}>登录易校园</Text>
            )}
          </PressableScale>
        </>
      ) : (
        <>
          <Text style={styles.fieldLabel}>水机号</Text>
          <View style={styles.codeRow}>
            <TextInput
              value={deviceNum}
              onChangeText={(text) => setDeviceNum(text.replace(/[^\d]/g, '').slice(0, 12))}
              placeholder="例如 93388"
              placeholderTextColor={colors.subtle}
              keyboardType="number-pad"
              style={[styles.input, { flex: 1 }]}
            />
            <PressableScale
              onPress={() => void runWater('info')}
              disabled={busy !== null}
              style={[styles.codeBtn, busy !== null && styles.btnDisabled]}
            >
              {busy === 'info' ? (
                <ActivityIndicator size="small" color={colors.indigo} />
              ) : (
                <>
                  <Wallet size={14} color={colors.indigo} />
                  <Text style={styles.codeBtnText}>查余额</Text>
                </>
              )}
            </PressableScale>
          </View>

          {info ? (
            <View style={styles.infoBox}>
              <Text style={styles.balanceText}>¥{info.cardMoney || '0.00'}</Text>
              <Text style={styles.muted}>
                {info.deviceName || `水机 ${info.deviceNum}`}
                {info.preSetAmount ? ` · 预扣 ¥${info.preSetAmount}` : ''}
              </Text>
            </View>
          ) : null}

          <View style={styles.btnRow}>
            <PressableScale
              onPress={() => void runWater('start')}
              disabled={busy !== null}
              style={[styles.primaryBtn, styles.flexBtn, busy !== null && styles.btnDisabled]}
            >
              {busy === 'start' ? (
                <ActivityIndicator size="small" color={colors.onAccent} />
              ) : (
                <>
                  <Play size={15} color={colors.onAccent} />
                  <Text style={styles.primaryBtnText}>开始出水</Text>
                </>
              )}
            </PressableScale>
            <PressableScale
              onPress={() => void runWater('stop')}
              disabled={busy !== null}
              style={[styles.stopBtn, busy !== null && styles.btnDisabled]}
            >
              {busy === 'stop' ? (
                <ActivityIndicator size="small" color={colors.indigo} />
              ) : (
                <>
                  <Square size={14} color={colors.indigo} />
                  <Text style={styles.codeBtnText}>结束出水</Text>
                </>
              )}
            </PressableScale>
          </View>

          <PressableScale
            onPress={() => void runWater('records')}
            disabled={busy !== null}
            style={[styles.outlineBtn, busy !== null && styles.btnDisabled]}
          >
            {busy === 'records' ? (
              <ActivityIndicator size="small" color={colors.indigo} />
            ) : (
              <>
                <ReceiptText size={14} color={colors.indigo} />
                <Text style={styles.codeBtnText}>最近用水记录</Text>
              </>
            )}
          </PressableScale>

          {records.map((record, index) => (
            <PressableScale
              key={`${record.orderCode}-${index}`}
              onPress={() => record.deviceNum && setDeviceNum(record.deviceNum)}
              style={styles.recordRow}
            >
              <View style={{ flex: 1 }}>
                <Text style={styles.recordTitle}>
                  {record.deviceName || `水机 ${record.deviceNum}`}
                </Text>
                <Text style={styles.muted}>{record.useTime}</Text>
              </View>
              <Text style={styles.recordMoney}>-¥{record.useMoney || '0.00'}</Text>
            </PressableScale>
          ))}
        </>
      )}

      <PressableScale onPress={onOpenApp} style={styles.openAppBtn}>
        <RefreshCw size={13} color={colors.muted} />
        <Text style={styles.openAppText}>充值或异常时打开易校园 App</Text>
      </PressableScale>
    </GlassSurface>
  )
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    card: { borderRadius: 20, marginBottom: 12 },
    cardInner: { padding: 16 },
    cardHeader: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    iconBox: {
      width: 44,
      height: 44,
      borderRadius: 14,
      alignItems: 'center',
      justifyContent: 'center',
    },
    cardTitle: {
      color: colors.text,
      fontSize: 15.5,
      fontFamily: PAPER_SERIF_FONT,
      fontWeight: '700',
    },
    cardSub: {
      marginTop: 2,
      color: colors.muted,
      fontSize: 11,
      fontFamily: PAPER_BODY_FONT,
    },
    cardDesc: {
      marginTop: 11,
      color: colors.muted,
      fontSize: 12,
      lineHeight: 18.5,
      fontFamily: PAPER_BODY_FONT,
    },
    muted: { color: colors.muted, fontSize: 11.5, fontFamily: PAPER_BODY_FONT },
    loadingRow: {
      marginTop: 16,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    logoutBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 999,
      backgroundColor: colors.surfaceAlt,
    },
    logoutText: { color: colors.red, fontSize: 11.5, fontWeight: '600' },
    fieldLabel: {
      marginTop: 12,
      marginBottom: 6,
      color: colors.muted,
      fontSize: 11.5,
      fontWeight: '600',
    },
    input: {
      height: 44,
      borderRadius: 12,
      paddingHorizontal: 12,
      backgroundColor: colors.surfaceAlt,
      color: colors.text,
      fontSize: 13,
    },
    codeRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    codeBtn: {
      height: 44,
      minWidth: 104,
      paddingHorizontal: 12,
      borderRadius: 12,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 5,
      backgroundColor: colors.indigoSoft,
    },
    codeBtnText: { color: colors.indigo, fontSize: 12.5, fontWeight: '700' },
    captchaImage: { width: 104, height: 44, borderRadius: 12, backgroundColor: colors.surfaceAlt },
    primaryBtn: {
      marginTop: 14,
      height: 44,
      borderRadius: 13,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 7,
      backgroundColor: colors.indigo,
    },
    flexBtn: { flex: 1, marginTop: 0 },
    primaryBtnText: { color: colors.onAccent, fontSize: 13, fontWeight: '700' },
    btnDisabled: { opacity: 0.55 },
    infoBox: {
      marginTop: 14,
      padding: 14,
      borderRadius: 14,
      backgroundColor: colors.surfaceAlt,
      alignItems: 'center',
      gap: 3,
    },
    balanceText: { color: colors.text, fontSize: 26, fontWeight: '800' },
    btnRow: { marginTop: 14, flexDirection: 'row', alignItems: 'center', gap: 10 },
    stopBtn: {
      height: 44,
      paddingHorizontal: 16,
      borderRadius: 13,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      backgroundColor: colors.indigoSoft,
    },
    outlineBtn: {
      marginTop: 10,
      height: 42,
      borderRadius: 12,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      backgroundColor: colors.surfaceAlt,
    },
    recordRow: {
      marginTop: 10,
      paddingVertical: 10,
      paddingHorizontal: 12,
      borderRadius: 12,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      backgroundColor: colors.surfaceAlt,
    },
    recordTitle: { color: colors.text, fontSize: 12.5, fontWeight: '600' },
    recordMoney: { color: colors.text, fontSize: 12.5, fontWeight: '700' },
    openAppBtn: {
      marginTop: 12,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 5,
      paddingVertical: 4,
    },
    openAppText: { color: colors.muted, fontSize: 11.5, fontFamily: PAPER_BODY_FONT },
  })
}

function useStyles() {
  const { colors } = useTheme()
  return useMemo(() => createStyles(colors), [colors])
}
