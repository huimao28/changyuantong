import { router, useFocusEffect } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ChevronRight,
  Clock3,
  Droplets,
  HelpCircle,
  LockKeyhole,
  RefreshCw,
  ShieldCheck,
  WashingMachine,
  XCircle,
} from 'lucide-react-native'
import { useCallback, useMemo, useState } from 'react'
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { GlassSurface } from '../components/PaperUI'
import { PressableScale } from '../components/PressableScale'
import { showToast } from '../components/Toast'
import {
  formatSavedTime,
  inspectAllCredentials,
  inspectGudongHealth,
  inspectJingxiangHealth,
  inspectQingningHealth,
  type CredentialHealthItem,
  type CredentialProviderId,
  type CredentialStatus,
} from '../services/credentialHealth'
import { useTheme } from '../state/ThemeProvider'
import type { ThemeColors } from '../theme'
import { PAPER_BODY_FONT, PAPER_SERIF_FONT } from '../theme/paper'

export default function CredentialHealthScreen() {
  const { colors, mode } = useTheme()
  const styles = useStyles()
  const insets = useSafeAreaInsets()

  const [items, setItems] = useState<CredentialHealthItem[]>([])
  const [loading, setLoading] = useState(true)
  const [probingAll, setProbingAll] = useState(false)
  const [probingId, setProbingId] = useState<CredentialProviderId | null>(null)

  const loadLocal = useCallback(async () => {
    setLoading(true)
    try {
      const list = await inspectAllCredentials(false)
      setItems(list)
    } finally {
      setLoading(false)
    }
  }, [])

  useFocusEffect(
    useCallback(() => {
      void loadLocal()
      return undefined
    }, [loadLocal]),
  )

  const probeAll = async () => {
    if (probingAll) return
    setProbingAll(true)
    try {
      const list = await inspectAllCredentials(true)
      setItems(list)
      const issues = list.filter((x) => x.status === 'expired' || x.status === 'expiring').length
      showToast(issues > 0 ? `检测完成：发现 ${issues} 项需要关注` : '全部已配置凭证检测通过')
    } finally {
      setProbingAll(false)
    }
  }

  const probeSingle = async (id: CredentialProviderId) => {
    if (probingId || probingAll) return
    setProbingId(id)
    try {
      const next =
        id === 'gudong'
          ? await inspectGudongHealth(true)
          : id === 'jingxiang'
            ? await inspectJingxiangHealth(true)
            : await inspectQingningHealth(true)
      setItems((prev) => prev.map((it) => (it.id === id ? next : it)))
      showToast(`${next.title}：${next.statusText}`)
    } finally {
      setProbingId(null)
    }
  }

  const okCount = items.filter((x) => x.status === 'ok').length
  const warnCount = items.filter((x) => x.status === 'expiring' || x.status === 'expired').length
  const missingCount = items.filter((x) => x.status === 'missing').length

  const providerIcon = (id: CredentialProviderId) => {
    if (id === 'gudong') return LockKeyhole
    if (id === 'jingxiang') return WashingMachine
    return Droplets
  }

  const statusMeta = (status: CredentialStatus) => {
    if (status === 'ok') {
      return { bg: colors.greenSoft, color: colors.green, Icon: CheckCircle2 }
    }
    if (status === 'expiring') {
      return { bg: 'rgba(217, 119, 6, 0.14)', color: colors.amber, Icon: Clock3 }
    }
    if (status === 'expired') {
      return { bg: colors.redSoft, color: colors.red, Icon: XCircle }
    }
    return { bg: colors.surfaceAlt, color: colors.muted, Icon: AlertTriangle }
  }

  return (
    <View style={styles.root}>
      <StatusBar style={mode === 'dark' ? 'light' : 'dark'} />
      <View style={[styles.topBar, { paddingTop: insets.top + 8 }]}>
        <PressableScale onPress={() => router.back()} style={styles.backBtn} hitSlop={8}>
          <ArrowLeft size={20} color={colors.text} />
        </PressableScale>
        <View style={{ flex: 1 }}>
          <Text style={styles.topTitle}>凭证健康状态</Text>
          <Text style={styles.topSub}>咕咚 · 净享 · 青柠三方登录凭证统一体检</Text>
        </View>
        <PressableScale
          onPress={() => void probeAll()}
          disabled={probingAll}
          style={[styles.probeAllBtn, probingAll && { opacity: 0.6 }]}
        >
          {probingAll ? (
            <ActivityIndicator size="small" color={colors.onAccent} />
          ) : (
            <RefreshCw size={14} color={colors.onAccent} />
          )}
          <Text style={styles.probeAllText}>{probingAll ? '检测中' : '一键检测'}</Text>
        </PressableScale>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(insets.bottom, 16) + 28 },
        ]}
      >
        <GlassSurface style={styles.summaryCard} contentStyle={styles.summaryInner}>
          <View style={styles.summaryHead}>
            <View style={[styles.summaryIcon, { backgroundColor: colors.indigoSoft }]}>
              <ShieldCheck size={20} color={colors.indigo} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.summaryTitle}>本机加密存储（SecureStore）</Text>
              <Text style={styles.summarySub}>
                所有 openId / code / 票据均仅保存在手机本地，点击检测仅发只读校验请求。
              </Text>
            </View>
          </View>
          <View style={styles.statRow}>
            <View style={[styles.statPill, { backgroundColor: colors.greenSoft }]}>
              <Text style={[styles.statNum, { color: colors.green }]}>{okCount}</Text>
              <Text style={[styles.statLabel, { color: colors.green }]}>正常</Text>
            </View>
            <View style={[styles.statPill, { backgroundColor: 'rgba(217, 119, 6, 0.14)' }]}>
              <Text style={[styles.statNum, { color: colors.amber }]}>{warnCount}</Text>
              <Text style={[styles.statLabel, { color: colors.amber }]}>将到期 / 失效</Text>
            </View>
            <View style={[styles.statPill, { backgroundColor: colors.surfaceAlt }]}>
              <Text style={[styles.statNum, { color: colors.muted }]}>{missingCount}</Text>
              <Text style={[styles.statLabel, { color: colors.muted }]}>未配置</Text>
            </View>
          </View>
        </GlassSurface>

        {loading && items.length === 0 ? (
          <View style={styles.loadingWrap}>
            <ActivityIndicator size="small" color={colors.indigo} />
            <Text style={styles.loadingText}>正在读取本机凭证状态…</Text>
          </View>
        ) : (
          items.map((item) => {
            const Icon = providerIcon(item.id)
            const badge = statusMeta(item.status)
            const BadgeIcon = badge.Icon
            const busy = probingAll || probingId === item.id
            const needsRecapture = item.status === 'expired' || item.status === 'expiring' || item.status === 'missing'

            return (
              <GlassSurface key={item.id} style={styles.itemCard} contentStyle={styles.itemInner}>
                <View style={styles.itemHead}>
                  <View style={[styles.itemIcon, { backgroundColor: colors.indigoSoft }]}>
                    <Icon size={18} color={colors.indigo} />
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.itemTitle} numberOfLines={1}>
                      {item.title}
                    </Text>
                    <Text style={styles.itemSub} numberOfLines={1}>
                      {item.credentialLabel}
                    </Text>
                  </View>
                  <View style={[styles.statusBadge, { backgroundColor: badge.bg }]}>
                    <BadgeIcon size={12} color={badge.color} />
                    <Text style={[styles.statusText, { color: badge.color }]}>
                      {item.statusText}
                    </Text>
                  </View>
                </View>

                <Text style={styles.detailText}>{item.detail}</Text>

                <View style={styles.metaRow}>
                  <Text style={styles.metaText}>
                    最近保存：{formatSavedTime(item.savedAt)}
                  </Text>
                  {item.remainingDays !== null ? (
                    <Text
                      style={[
                        styles.metaText,
                        {
                          color:
                            item.remainingDays <= 2 ? colors.amber : colors.muted,
                          fontWeight: item.remainingDays <= 2 ? '700' : '500',
                        },
                      ]}
                    >
                      参考剩余约 {item.remainingDays} 天
                    </Text>
                  ) : null}
                </View>

                <View style={styles.actionRow}>
                  {item.status !== 'missing' ? (
                    <PressableScale
                      onPress={() => void probeSingle(item.id)}
                      disabled={busy}
                      style={[styles.outlineBtn, busy && { opacity: 0.6 }]}
                    >
                      {busy ? (
                        <ActivityIndicator size="small" color={colors.indigo} />
                      ) : (
                        <RefreshCw size={13} color={colors.indigo} />
                      )}
                      <Text style={styles.outlineBtnText}>检测</Text>
                    </PressableScale>
                  ) : null}

                  <PressableScale
                    onPress={() => router.push(item.guideRoute)}
                    style={[
                      needsRecapture ? styles.primaryBtn : styles.outlineBtn,
                      { flex: 1 },
                    ]}
                  >
                    <HelpCircle
                      size={14}
                      color={needsRecapture ? colors.onAccent : colors.indigo}
                    />
                    <Text
                      style={
                        needsRecapture ? styles.primaryBtnText : styles.outlineBtnText
                      }
                    >
                      {item.status === 'missing'
                        ? '查看抓取引导'
                        : item.status === 'expired' || item.status === 'expiring'
                          ? '去重抓凭证'
                          : '抓取引导'}
                    </Text>
                  </PressableScale>

                  <PressableScale
                    onPress={() => router.push(item.targetRoute)}
                    style={styles.goBtn}
                  >
                    <Text style={styles.goBtnText}>进入</Text>
                    <ChevronRight size={14} color={colors.muted} />
                  </PressableScale>
                </View>
              </GlassSurface>
            )
          })
        )}
      </ScrollView>
    </View>
  )
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    root: { flex: 1, backgroundColor: colors.background },
    topBar: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      paddingHorizontal: 16,
      paddingBottom: 12,
    },
    backBtn: {
      width: 38,
      height: 38,
      borderRadius: 19,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.surface,
    },
    topTitle: {
      color: colors.text,
      fontSize: 18,
      fontFamily: PAPER_SERIF_FONT,
      fontWeight: '800',
    },
    topSub: {
      marginTop: 2,
      color: colors.muted,
      fontSize: 11.5,
      fontFamily: PAPER_BODY_FONT,
    },
    probeAllBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      height: 36,
      paddingHorizontal: 13,
      borderRadius: 999,
      backgroundColor: colors.indigo,
    },
    probeAllText: {
      color: colors.onAccent,
      fontSize: 12,
      fontWeight: '700',
    },
    scrollContent: {
      paddingHorizontal: 16,
      paddingTop: 4,
      gap: 12,
    },
    summaryCard: {
      borderRadius: 22,
    },
    summaryInner: {
      padding: 16,
    },
    summaryHead: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
    },
    summaryIcon: {
      width: 42,
      height: 42,
      borderRadius: 21,
      alignItems: 'center',
      justifyContent: 'center',
    },
    summaryTitle: {
      color: colors.text,
      fontSize: 14.5,
      fontWeight: '800',
    },
    summarySub: {
      marginTop: 2,
      color: colors.muted,
      fontSize: 11.5,
      lineHeight: 16,
    },
    statRow: {
      flexDirection: 'row',
      gap: 8,
      marginTop: 14,
    },
    statPill: {
      flex: 1,
      borderRadius: 16,
      paddingVertical: 10,
      alignItems: 'center',
      justifyContent: 'center',
    },
    statNum: {
      fontSize: 18,
      fontWeight: '800',
    },
    statLabel: {
      marginTop: 2,
      fontSize: 11,
      fontWeight: '700',
    },
    loadingWrap: {
      paddingVertical: 32,
      alignItems: 'center',
      gap: 8,
    },
    loadingText: {
      color: colors.muted,
      fontSize: 12,
    },
    itemCard: {
      borderRadius: 22,
    },
    itemInner: {
      padding: 16,
    },
    itemHead: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
    },
    itemIcon: {
      width: 38,
      height: 38,
      borderRadius: 14,
      alignItems: 'center',
      justifyContent: 'center',
    },
    itemTitle: {
      color: colors.text,
      fontSize: 14.5,
      fontWeight: '800',
    },
    itemSub: {
      marginTop: 2,
      color: colors.muted,
      fontSize: 11.5,
    },
    statusBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: 999,
    },
    statusText: {
      fontSize: 11,
      fontWeight: '700',
    },
    detailText: {
      marginTop: 11,
      color: colors.text,
      fontSize: 12.5,
      lineHeight: 19,
    },
    metaRow: {
      marginTop: 8,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
    },
    metaText: {
      color: colors.muted,
      fontSize: 11,
    },
    actionRow: {
      marginTop: 12,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    primaryBtn: {
      height: 38,
      borderRadius: 999,
      paddingHorizontal: 14,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      backgroundColor: colors.indigo,
    },
    primaryBtnText: {
      color: colors.onAccent,
      fontSize: 12.5,
      fontWeight: '700',
    },
    outlineBtn: {
      height: 38,
      borderRadius: 999,
      paddingHorizontal: 13,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      backgroundColor: colors.indigoSoft,
    },
    outlineBtnText: {
      color: colors.indigo,
      fontSize: 12.5,
      fontWeight: '700',
    },
    goBtn: {
      height: 38,
      borderRadius: 999,
      paddingHorizontal: 12,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 2,
      backgroundColor: colors.surfaceAlt,
    },
    goBtnText: {
      color: colors.muted,
      fontSize: 12,
      fontWeight: '700',
    },
  })
}

function useStyles() {
  const { colors } = useTheme()
  return useMemo(() => createStyles(colors), [colors])
}
