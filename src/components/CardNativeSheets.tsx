import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  AlertTriangle,
  CheckCircle2,
  CreditCard,
  Delete,
  Eye,
  EyeOff,
  History,
  Lock,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Unlock,
} from 'lucide-react-native'
import {
  ActivityIndicator,
  Image,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native'
import * as H from '../services/hbeu'
import { useTheme } from '../state/ThemeProvider'
import type { ThemeColors } from '../theme'
import { PAPER_BODY_FONT, PAPER_SERIF_FONT } from '../theme/paper'
import { friendlyError } from '../utils/errors'
import { appAlert } from './AppDialog'
import { PressableScale } from './PressableScale'
import { QrCodeSvg } from './QrCodeSvg'
import { showToast } from './Toast'
import { Sheet } from './ui'

interface PayCodeSheetProps {
  open: boolean
  onClose: () => void
  session: H.HbeuSession | null
  fallbackAccount?: string
}

export function PayCodeSheet({
  open,
  onClose,
  session,
  fallbackAccount,
}: PayCodeSheetProps) {
  const { colors } = useTheme()
  const styles = useStyles()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [methods, setMethods] = useState<H.PayCodeMethod[]>([])
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [barcodes, setBarcodes] = useState<string[]>([])
  const [codeIndex, setCodeIndex] = useState(0)
  const [expires, setExpires] = useState(60)
  const [countdown, setCountdown] = useState(60)
  const [showPlainCode, setShowPlainCode] = useState(false)

  const activeMethod = useMemo(
    () => methods.find((m) => m.id === selectedId) ?? methods[0] ?? null,
    [methods, selectedId],
  )
  const activeCode = barcodes[codeIndex] ?? barcodes[0] ?? ''

  const loadCodeForMethod = useCallback(
    async (method: H.PayCodeMethod) => {
      if (!session) return
      setLoading(true)
      setError(null)
      try {
        const res = await H.fetchPayBarCode(session, method)
        setBarcodes(res.barcodes)
        setCodeIndex(0)
        setExpires(res.expires)
        setCountdown(res.expires)
      } catch (e) {
        setError(friendlyError(e, '获取校园付款码失败'))
      } finally {
        setLoading(false)
      }
    },
    [session],
  )

  const initPayCode = useCallback(async () => {
    if (!session) return
    setLoading(true)
    setError(null)
    try {
      const list = await H.fetchPayCodeMethods(session)
      let picked = list.find((m) => m.status !== 0) ?? list[0]
      if (!picked && fallbackAccount) {
        picked = {
          id: 0,
          code: 'CARD',
          account: fallbackAccount,
          payacc: '###',
          paytype: '1',
          status: 1,
          label: '校园卡账户',
        }
      }
      setMethods(picked ? (list.length ? list : [picked]) : [])
      if (!picked) {
        setError('未查询到可用的校园卡付款账户')
        setLoading(false)
        return
      }
      setSelectedId(picked.id)
      const res = await H.fetchPayBarCode(session, picked)
      setBarcodes(res.barcodes)
      setCodeIndex(0)
      setExpires(res.expires)
      setCountdown(res.expires)
    } catch (e) {
      setError(friendlyError(e, '加载校园付款码失败'))
    } finally {
      setLoading(false)
    }
  }, [fallbackAccount, session])

  useEffect(() => {
    const timer = setTimeout(() => {
      if (open) {
        setShowPlainCode(false)
        void initPayCode()
      } else {
        setBarcodes([])
        setError(null)
      }
    }, 0)
    return () => clearTimeout(timer)
  }, [open, initPayCode])

  useEffect(() => {
    if (!open || !activeCode || loading) return undefined
    const timer = setInterval(() => {
      setCountdown((prev) => {
        if (prev <= 1) {
          if (barcodes.length > 1 && codeIndex + 1 < barcodes.length) {
            setCodeIndex((idx) => idx + 1)
            return expires
          }
          if (activeMethod) void loadCodeForMethod(activeMethod)
          return expires
        }
        return prev - 1
      })
    }, 1000)
    return () => clearInterval(timer)
  }, [open, activeCode, loading, barcodes.length, codeIndex, expires, activeMethod, loadCodeForMethod])

  const formattedCode = activeCode
    ? showPlainCode
      ? activeCode.replace(/(.{4})/g, '$1 ').trim()
      : `${activeCode.slice(0, 4)} •••• •••• ${activeCode.slice(-4)}`
    : ''

  return (
    <Sheet visible={open} onClose={onClose} title="校园卡付款码">
      <View style={styles.payWrap}>
        <View style={styles.payBanner}>
          <QrCode size={15} color={colors.indigo} />
          <Text style={styles.payBannerText}>
            食堂、超市 POS 机直接扫码支付 · 自动定时刷新
          </Text>
        </View>

        {methods.length > 1 ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.methodRow}
          >
            {methods.map((m) => {
              const selected = m.id === activeMethod?.id
              return (
                <PressableScale
                  key={m.id}
                  onPress={() => {
                    setSelectedId(m.id)
                    void loadCodeForMethod(m)
                  }}
                  style={[
                    styles.methodChip,
                    selected && { backgroundColor: colors.indigo, borderColor: colors.indigo },
                  ]}
                >
                  <Text
                    style={[
                      styles.methodChipText,
                      selected && { color: colors.onAccent },
                    ]}
                  >
                    {m.label}
                    {m.balanceText ? ` ${m.balanceText}` : ''}
                  </Text>
                </PressableScale>
              )
            })}
          </ScrollView>
        ) : null}

        <View style={styles.qrStage}>
          {loading ? (
            <View style={styles.qrPlaceholder}>
              <ActivityIndicator size="large" color={colors.indigo} />
              <Text style={styles.qrHint}>正在生成动态付款码…</Text>
            </View>
          ) : error ? (
            <View style={styles.qrPlaceholder}>
              <AlertTriangle size={28} color={colors.red} />
              <Text style={styles.qrError}>{error}</Text>
              <PressableScale
                onPress={() => (activeMethod ? void loadCodeForMethod(activeMethod) : void initPayCode())}
                style={styles.retryBtn}
              >
                <RefreshCw size={14} color={colors.onAccent} />
                <Text style={styles.retryBtnText}>重试获取</Text>
              </PressableScale>
            </View>
          ) : activeCode ? (
            <>
              <QrCodeSvg value={activeCode} size={224} />
              <PressableScale
                onPress={() => setShowPlainCode((v) => !v)}
                style={styles.codeLine}
              >
                <Text style={styles.codeNumber}>{formattedCode}</Text>
                {showPlainCode ? (
                  <EyeOff size={15} color={colors.subtle} />
                ) : (
                  <Eye size={15} color={colors.subtle} />
                )}
              </PressableScale>
              <Text style={styles.countdownText}>
                {activeMethod?.label || '校园卡'}
                {activeMethod?.balanceText ? ` · 余额 ${activeMethod.balanceText}` : ''} · {countdown}s 后自动刷新
              </Text>
            </>
          ) : null}
        </View>

        <View style={styles.footerRow}>
          <PressableScale
            onPress={() => (activeMethod ? void loadCodeForMethod(activeMethod) : void initPayCode())}
            disabled={loading}
            style={[styles.primaryBtn, { flex: 1 }, loading && { opacity: 0.6 }]}
          >
            <RefreshCw size={15} color={colors.onAccent} />
            <Text style={styles.primaryBtnText}>立即刷新付款码</Text>
          </PressableScale>
        </View>
      </View>
    </Sheet>
  )
}

interface CardLossSheetProps {
  open: boolean
  onClose: () => void
  session: H.HbeuSession | null
  account: string
  balance?: number
  lost: boolean
  onSuccess: () => Promise<void> | void
}

export function CardLossSheet({
  open,
  onClose,
  session,
  account,
  balance,
  lost,
  onSuccess,
}: CardLossSheetProps) {
  const { colors } = useTheme()
  const styles = useStyles()
  const [submitting, setSubmitting] = useState(false)
  const [kbLoading, setKbLoading] = useState(false)
  const [kb, setKb] = useState<H.SecurityKeyboardData | null>(null)
  const [kbError, setKbError] = useState<string | null>(null)
  const [digits, setDigits] = useState<string[]>([])

  const loadKeyboard = useCallback(async () => {
    if (!session) return
    setKbLoading(true)
    setKbError(null)
    setDigits([])
    try {
      const data = await H.fetchSecurityKeyboard(session)
      setKb(data)
    } catch (e) {
      setKbError(friendlyError(e, '加载安全数字键盘失败'))
    } finally {
      setKbLoading(false)
    }
  }, [session])

  useEffect(() => {
    const timer = setTimeout(() => {
      if (open && lost) {
        void loadKeyboard()
      } else if (!open) {
        setDigits([])
        setKbError(null)
      }
    }, 0)
    return () => clearTimeout(timer)
  }, [open, lost, loadKeyboard])

  const handleLoss = () => {
    if (!session || !account) return
    appAlert(
      '确认挂失校园卡？',
      `挂失后账号 ${account} 将立即冻结，无法在食堂、门禁及消费终端刷卡，找回后可随时在此解挂。`,
      [
        { text: '取消', style: 'cancel' },
        {
          text: '确认挂失',
          style: 'destructive',
          onPress: async () => {
            setSubmitting(true)
            try {
              const res = await H.lostCampusCard(session, account)
              showToast(res.message || '校园卡已挂失')
              await onSuccess()
              onClose()
            } catch (e) {
              appAlert('挂失失败', friendlyError(e, '无法挂失校园卡'))
            } finally {
              setSubmitting(false)
            }
          },
        },
      ],
    )
  }

  const handleUnloss = async (encodedTokens?: string[]) => {
    if (!session || !account) return
    const list = encodedTokens ?? digits
    if (kb && list.length !== 6) {
      showToast('请输入 6 位一卡通查询密码')
      return
    }
    setSubmitting(true)
    try {
      const res = await H.unlostCampusCard(
        session,
        account,
        kb ? { encodedPwd: list.join(''), keyboardUuid: kb.uuid } : undefined,
      )
      showToast(res.message || '校园卡已解挂')
      await onSuccess()
      onClose()
    } catch (e) {
      appAlert('解挂失败', friendlyError(e, '解挂失败，请核对 6 位查询密码'))
      setDigits([])
      if (lost) void loadKeyboard()
    } finally {
      setSubmitting(false)
    }
  }

  const tapKey = (index: number) => {
    if (!kb || submitting || digits.length >= 6) return
    const token = kb.numberKeyboard[index]
    if (token === undefined) return
    const next = [...digits, token]
    setDigits(next)
    if (next.length === 6) {
      void handleUnloss(next)
    }
  }

  return (
    <Sheet visible={open} onClose={onClose} title={lost ? '校园卡解挂' : '校园卡挂失'}>
      <View style={styles.lossWrap}>
        <View style={styles.cardSummary}>
          <View
            style={[
              styles.statusIconBox,
              { backgroundColor: (lost ? colors.red : colors.green) + '20' },
            ]}
          >
            {lost ? (
              <Lock size={20} color={colors.red} />
            ) : (
              <ShieldCheck size={20} color={colors.green} />
            )}
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.summaryTitle}>
              校园卡 · {lost ? '已挂失（冻结中）' : '状态正常'}
            </Text>
            <Text style={styles.summarySub}>
              卡号 {account || '--'}
              {typeof balance === 'number' ? ` · 余额 ¥${balance.toFixed(2)}` : ''}
            </Text>
          </View>
        </View>

        {!lost ? (
          <>
            <View style={styles.warnBox}>
              <AlertTriangle size={15} color={colors.amber} />
              <Text style={styles.warnText}>
                如果校园卡不慎遗失，建议立即挂失以防盗刷。挂失后找到卡片可直接在「常院通」内输入 6 位查询密码解挂，无需跑卡务中心。
              </Text>
            </View>
            <PressableScale
              onPress={handleLoss}
              disabled={submitting || !account}
              style={[
                styles.dangerBtn,
                (submitting || !account) && { opacity: 0.6 },
              ]}
            >
              {submitting ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Lock size={15} color="#FFFFFF" />
              )}
              <Text style={styles.dangerBtnText}>立即挂失校园卡</Text>
            </PressableScale>
          </>
        ) : (
          <>
            <Text style={styles.kbPrompt}>
              请输入 6 位一卡通查询密码以解除挂失（使用学校安全数字键盘）：
            </Text>
            <View style={styles.pinRow}>
              {[0, 1, 2, 3, 4, 5].map((idx) => (
                <View
                  key={idx}
                  style={[
                    styles.pinBox,
                    idx < digits.length && { borderColor: colors.indigo },
                  ]}
                >
                  {idx < digits.length ? <View style={styles.pinDot} /> : null}
                </View>
              ))}
            </View>

            {kbLoading ? (
              <View style={styles.centerBox}>
                <ActivityIndicator size="small" color={colors.indigo} />
                <Text style={styles.qrHint}>正在加载学校安全键盘…</Text>
              </View>
            ) : kbError ? (
              <View style={styles.centerBox}>
                <Text style={styles.qrError}>{kbError}</Text>
                <PressableScale onPress={() => void loadKeyboard()} style={styles.retryBtn}>
                  <RefreshCw size={14} color={colors.onAccent} />
                  <Text style={styles.retryBtnText}>重新加载键盘</Text>
                </PressableScale>
              </View>
            ) : kb ? (
              <View style={styles.kbGrid}>
                {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((idx) => (
                  <PressableScale
                    key={idx}
                    onPress={() => tapKey(idx)}
                    style={styles.kbKey}
                  >
                    <Image
                      source={{ uri: `data:image/png;base64,${kb.numberKeyboardImage[idx]}` }}
                      style={styles.kbImg}
                      resizeMode="contain"
                    />
                  </PressableScale>
                ))}
                <PressableScale
                  onPress={() => void loadKeyboard()}
                  style={[styles.kbKey, styles.kbKeyMuted]}
                >
                  <RefreshCw size={17} color={colors.muted} />
                </PressableScale>
                <PressableScale
                  onPress={() => tapKey(9)}
                  style={styles.kbKey}
                >
                  <Image
                    source={{ uri: `data:image/png;base64,${kb.numberKeyboardImage[9]}` }}
                    style={styles.kbImg}
                    resizeMode="contain"
                  />
                </PressableScale>
                <PressableScale
                  onPress={() => setDigits((d) => d.slice(0, -1))}
                  style={[styles.kbKey, styles.kbKeyMuted]}
                >
                  <Delete size={18} color={colors.muted} />
                </PressableScale>
              </View>
            ) : null}

            <PressableScale
              onPress={() => void handleUnloss()}
              disabled={submitting || (Boolean(kb) && digits.length < 6)}
              style={[
                styles.primaryBtn,
                (submitting || (Boolean(kb) && digits.length < 6)) && { opacity: 0.55 },
              ]}
            >
              {submitting ? (
                <ActivityIndicator size="small" color={colors.onAccent} />
              ) : (
                <Unlock size={15} color={colors.onAccent} />
              )}
              <Text style={styles.primaryBtnText}>确认解挂</Text>
            </PressableScale>
          </>
        )}
      </View>
    </Sheet>
  )
}

interface ChargeOrdersSheetProps {
  open: boolean
  onClose: () => void
  session: H.HbeuSession | null
}

function formatChargeOrderStatus(status?: number): { label: string; ok: boolean } {
  if (status === 1 || status === 2 || status === 4) return { label: '缴费成功', ok: true }
  if (status === 0) return { label: '待支付', ok: false }
  if (status === 3 || status === 5) return { label: '已取消', ok: false }
  return { label: status != null ? `状态 ${status}` : '已提交', ok: true }
}

export function ChargeOrdersSheet({ open, onClose, session }: ChargeOrdersSheetProps) {
  const { colors } = useTheme()
  const styles = useStyles()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [orders, setOrders] = useState<H.ChargeOrder[]>([])

  const loadOrders = useCallback(async () => {
    if (!session) return
    setLoading(true)
    setError(null)
    try {
      const list = await H.fetchChargeOrders(session)
      setOrders(list)
    } catch (e) {
      setError(friendlyError(e, '加载水电缴费记录失败'))
    } finally {
      setLoading(false)
    }
  }, [session])

  useEffect(() => {
    if (!open) return undefined
    const timer = setTimeout(() => {
      void loadOrders()
    }, 0)
    return () => clearTimeout(timer)
  }, [open, loadOrders])

  return (
    <Sheet visible={open} onClose={onClose} title="水电缴费记录">
      {loading ? (
        <View style={styles.centerBox}>
          <ActivityIndicator size="small" color={colors.indigo} />
          <Text style={styles.qrHint}>正在同步历史订单…</Text>
        </View>
      ) : error ? (
        <View style={styles.centerBox}>
          <Text style={styles.qrError}>{error}</Text>
          <PressableScale onPress={() => void loadOrders()} style={styles.retryBtn}>
            <RefreshCw size={14} color={colors.onAccent} />
            <Text style={styles.retryBtnText}>重试</Text>
          </PressableScale>
        </View>
      ) : orders.length === 0 ? (
        <View style={styles.centerBox}>
          <History size={28} color={colors.subtle} />
          <Text style={styles.qrHint}>暂无电费或冷水缴费记录</Text>
        </View>
      ) : (
        <ScrollView style={{ maxHeight: 420 }} showsVerticalScrollIndicator={false}>
          {orders.map((order, idx) => {
            const rawAmt = Number(order.actulamt ?? order.tranamt ?? 0)
            const yuan = rawAmt >= 100 && Number.isInteger(rawAmt) ? rawAmt / 100 : rawAmt
            const status = formatChargeOrderStatus(order.status)
            return (
              <View key={order.orderid || String(idx)} style={styles.orderRow}>
                <View
                  style={[
                    styles.orderIcon,
                    { backgroundColor: (status.ok ? colors.green : colors.amber) + '1D' },
                  ]}
                >
                  {status.ok ? (
                    <CheckCircle2 size={16} color={colors.green} />
                  ) : (
                    <CreditCard size={16} color={colors.amber} />
                  )}
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.orderTitle} numberOfLines={1}>
                    {order.abstracts || '宿舍水电充值'}
                  </Text>
                  <Text style={styles.orderMeta} numberOfLines={1}>
                    {order.successdate || order.commitdate || '近期订单'} · {status.label}
                  </Text>
                </View>
                <Text style={styles.orderAmt}>¥{yuan.toFixed(2)}</Text>
              </View>
            )
          })}
        </ScrollView>
      )}
    </Sheet>
  )
}

interface CardChangePwdSheetProps {
  open: boolean
  onClose: () => void
  session: H.HbeuSession | null
  account: string
}

export function CardChangePwdSheet({
  open,
  onClose,
  session,
  account,
}: CardChangePwdSheetProps) {
  const { colors } = useTheme()
  const styles = useStyles()
  const [step, setStep] = useState<'old' | 'new' | 'confirm'>('old')
  const [kbLoading, setKbLoading] = useState(false)
  const [kbError, setKbError] = useState<string | null>(null)
  const [kb, setKb] = useState<H.SecurityKeyboardData | null>(null)
  const [digits, setDigits] = useState<string[]>([])
  const [oldPart, setOldPart] = useState<{ pwd: string; uuid: string } | null>(null)
  const [newPart, setNewPart] = useState<{ pwd: string; uuid: string } | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const loadKb = useCallback(async () => {
    if (!session) return
    setKbLoading(true)
    setKbError(null)
    setDigits([])
    try {
      const data = await H.fetchSecurityKeyboard(session)
      setKb(data)
    } catch (e) {
      setKbError(friendlyError(e, '加载安全数字键盘失败'))
    } finally {
      setKbLoading(false)
    }
  }, [session])

  useEffect(() => {
    const timer = setTimeout(() => {
      if (open) {
        setStep('old')
        setOldPart(null)
        setNewPart(null)
        setDigits([])
        void loadKb()
      } else {
        setDigits([])
        setKbError(null)
      }
    }, 0)
    return () => clearTimeout(timer)
  }, [open, loadKb])

  const submitChange = async (confirmTokens: string[], confirmUuid: string) => {
    if (!session || !account || !oldPart || !newPart) return
    setSubmitting(true)
    try {
      const res = await H.modifyCampusCardPassword(session, {
        account,
        oldPwd: oldPart.pwd,
        oldUuid: oldPart.uuid,
        newPwd: newPart.pwd,
        newUuid: newPart.uuid,
        reNewPwd: confirmTokens.join(''),
        reNewUuid: confirmUuid,
      })
      showToast(res.message || '一卡通查询密码修改成功')
      onClose()
    } catch (e) {
      appAlert('修改失败', friendlyError(e, '修改密码失败，请核对原密码或两次新密码是否一致'))
      setStep('old')
      setOldPart(null)
      setNewPart(null)
      void loadKb()
    } finally {
      setSubmitting(false)
    }
  }

  const tapKey = (idx: number) => {
    if (!kb || submitting || digits.length >= 6) return
    const token = kb.numberKeyboard[idx]
    if (token === undefined) return
    const next = [...digits, token]
    setDigits(next)
    if (next.length < 6) return

    if (step === 'old') {
      setOldPart({ pwd: next.join(''), uuid: kb.uuid })
      setStep('new')
      void loadKb()
    } else if (step === 'new') {
      setNewPart({ pwd: next.join(''), uuid: kb.uuid })
      setStep('confirm')
      void loadKb()
    } else {
      void submitChange(next, kb.uuid)
    }
  }

  const stepPrompt =
    step === 'old'
      ? '第 1 / 3 步：请输入当前 6 位查询密码'
      : step === 'new'
        ? '第 2 / 3 步：请输入新的 6 位查询密码'
        : '第 3 / 3 步：请再次输入新密码确认'

  return (
    <Sheet visible={open} onClose={onClose} title="修改一卡通查询密码">
      <View style={styles.lossWrap}>
        <Text style={styles.kbPrompt}>{stepPrompt}</Text>
        <View style={styles.pinRow}>
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <View
              key={i}
              style={[
                styles.pinBox,
                i < digits.length && { borderColor: colors.indigo },
              ]}
            >
              {i < digits.length ? <View style={styles.pinDot} /> : null}
            </View>
          ))}
        </View>

        {kbLoading || submitting ? (
          <View style={styles.centerBox}>
            <ActivityIndicator size="small" color={colors.indigo} />
            <Text style={styles.qrHint}>
              {submitting ? '正在提交修改…' : '正在加载安全数字键盘…'}
            </Text>
          </View>
        ) : kbError ? (
          <View style={styles.centerBox}>
            <Text style={styles.qrError}>{kbError}</Text>
            <PressableScale onPress={() => void loadKb()} style={styles.retryBtn}>
              <RefreshCw size={14} color={colors.onAccent} />
              <Text style={styles.retryBtnText}>重新加载</Text>
            </PressableScale>
          </View>
        ) : kb ? (
          <View style={styles.kbGrid}>
            {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
              <PressableScale key={i} onPress={() => tapKey(i)} style={styles.kbKey}>
                <Image
                  source={{ uri: `data:image/png;base64,${kb.numberKeyboardImage[i]}` }}
                  style={styles.kbImg}
                  resizeMode="contain"
                />
              </PressableScale>
            ))}
            <PressableScale
              onPress={() => {
                setStep('old')
                setOldPart(null)
                setNewPart(null)
                void loadKb()
              }}
              style={[styles.kbKey, styles.kbKeyMuted]}
            >
              <RefreshCw size={17} color={colors.muted} />
            </PressableScale>
            <PressableScale onPress={() => tapKey(9)} style={styles.kbKey}>
              <Image
                source={{ uri: `data:image/png;base64,${kb.numberKeyboardImage[9]}` }}
                style={styles.kbImg}
                resizeMode="contain"
              />
            </PressableScale>
            <PressableScale
              onPress={() => setDigits((d) => d.slice(0, -1))}
              style={[styles.kbKey, styles.kbKeyMuted]}
            >
              <Delete size={18} color={colors.muted} />
            </PressableScale>
          </View>
        ) : null}
      </View>
    </Sheet>
  )
}

function createStyles(c: ThemeColors) {
  return StyleSheet.create({
    payWrap: { gap: 12 },
    payBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      paddingHorizontal: 12,
      paddingVertical: 9,
      borderRadius: 14,
      backgroundColor: c.indigoSoft,
    },
    payBannerText: {
      flex: 1,
      fontSize: 12,
      fontWeight: '600',
      color: c.indigo,
      fontFamily: PAPER_BODY_FONT,
    },
    methodRow: { gap: 8, paddingVertical: 2 },
    methodChip: {
      paddingHorizontal: 12,
      paddingVertical: 7,
      borderRadius: 999,
      backgroundColor: c.surface,
      borderWidth: 1,
      borderColor: c.line,
    },
    methodChipText: {
      fontSize: 12,
      fontWeight: '600',
      color: c.muted,
      fontFamily: PAPER_BODY_FONT,
    },
    qrStage: {
      alignItems: 'center',
      justifyContent: 'center',
      paddingVertical: 18,
      paddingHorizontal: 16,
      borderRadius: 24,
      backgroundColor: c.surface,
      borderWidth: 1,
      borderColor: c.line,
      minHeight: 290,
      gap: 12,
    },
    qrPlaceholder: {
      alignItems: 'center',
      justifyContent: 'center',
      gap: 10,
      paddingVertical: 24,
    },
    qrHint: {
      fontSize: 13,
      color: c.subtle,
      fontFamily: PAPER_BODY_FONT,
    },
    qrError: {
      fontSize: 13,
      color: c.red,
      textAlign: 'center',
      lineHeight: 19,
      fontFamily: PAPER_BODY_FONT,
    },
    codeLine: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      paddingHorizontal: 14,
      paddingVertical: 6,
      borderRadius: 999,
      backgroundColor: c.surfaceAlt,
    },
    codeNumber: {
      fontSize: 14,
      fontWeight: '700',
      letterSpacing: 1,
      color: c.text,
      fontVariant: ['tabular-nums'],
    },
    countdownText: {
      fontSize: 12,
      color: c.subtle,
      fontFamily: PAPER_BODY_FONT,
    },
    footerRow: {
      flexDirection: 'row',
      gap: 10,
    },
    primaryBtn: {
      height: 46,
      borderRadius: 999,
      backgroundColor: c.indigo,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 7,
      paddingHorizontal: 18,
    },
    primaryBtnText: {
      fontSize: 14,
      fontWeight: '700',
      color: c.onAccent,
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
      fontFamily: PAPER_BODY_FONT,
    },
    lossWrap: { gap: 14 },
    cardSummary: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      padding: 14,
      borderRadius: 20,
      backgroundColor: c.surface,
      borderWidth: 1,
      borderColor: c.line,
    },
    statusIconBox: {
      width: 44,
      height: 44,
      borderRadius: 15,
      alignItems: 'center',
      justifyContent: 'center',
    },
    summaryTitle: {
      fontSize: 15,
      fontWeight: '700',
      color: c.text,
      fontFamily: PAPER_SERIF_FONT,
    },
    summarySub: {
      marginTop: 2,
      fontSize: 12,
      color: c.subtle,
      fontFamily: PAPER_BODY_FONT,
    },
    warnBox: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 8,
      padding: 12,
      borderRadius: 16,
      backgroundColor: c.amber + '16',
    },
    warnText: {
      flex: 1,
      fontSize: 12.5,
      lineHeight: 19,
      color: c.muted,
      fontFamily: PAPER_BODY_FONT,
    },
    dangerBtn: {
      height: 48,
      borderRadius: 999,
      backgroundColor: c.red,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 7,
    },
    dangerBtnText: {
      fontSize: 14,
      fontWeight: '700',
      color: '#FFFFFF',
      fontFamily: PAPER_BODY_FONT,
    },
    kbPrompt: {
      fontSize: 12.5,
      color: c.muted,
      fontFamily: PAPER_BODY_FONT,
    },
    pinRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      gap: 8,
    },
    pinBox: {
      flex: 1,
      height: 46,
      borderRadius: 14,
      borderWidth: 1.5,
      borderColor: c.line,
      backgroundColor: c.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    pinDot: {
      width: 11,
      height: 11,
      borderRadius: 999,
      backgroundColor: c.indigo,
    },
    kbGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
    },
    kbKey: {
      width: '31%',
      height: 48,
      borderRadius: 14,
      backgroundColor: '#FFFFFF',
      borderWidth: 1,
      borderColor: c.line,
      alignItems: 'center',
      justifyContent: 'center',
    },
    kbKeyMuted: {
      backgroundColor: c.surfaceAlt,
    },
    kbImg: {
      width: 28,
      height: 28,
    },
    centerBox: {
      alignItems: 'center',
      justifyContent: 'center',
      gap: 10,
      paddingVertical: 32,
    },
    orderRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      paddingVertical: 11,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: c.line,
    },
    orderIcon: {
      width: 34,
      height: 34,
      borderRadius: 12,
      alignItems: 'center',
      justifyContent: 'center',
    },
    orderTitle: {
      fontSize: 14,
      fontWeight: '600',
      color: c.text,
      fontFamily: PAPER_BODY_FONT,
    },
    orderMeta: {
      marginTop: 2,
      fontSize: 11.5,
      color: c.subtle,
      fontFamily: PAPER_BODY_FONT,
    },
    orderAmt: {
      fontSize: 15,
      fontWeight: '700',
      color: c.indigo,
      fontVariant: ['tabular-nums'],
    },
  })
}

function useStyles() {
  const { colors } = useTheme()
  return useMemo(() => createStyles(colors), [colors])
}
