import { router, useFocusEffect } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import {
  ArrowLeft,
  Bell,
  BellRing,
  CheckCircle2,
  CreditCard,
  Droplets,
  RefreshCw,
  ShieldCheck,
  WashingMachine,
  Zap,
} from 'lucide-react-native'
import { useCallback, useMemo, useState } from 'react'
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { AnimatedSwitch } from '../components/AnimatedSwitch'
import { GlassSurface } from '../components/PaperUI'
import { PressableScale } from '../components/PressableScale'
import { showToast } from '../components/Toast'
import {
  BALANCE_SOURCE_META,
  DEFAULT_LOW_BALANCE_CONFIG,
  getNotificationPermissionStatus,
  readCachedBalances,
  readLowBalanceConfig,
  requestNotificationPermission,
  runLowBalanceCheck,
  saveLowBalanceConfig,
  type BalanceSourceId,
  type CachedBalanceMap,
  type LowBalanceConfig,
} from '../services/lowBalanceAlert'
import { useTheme } from '../state/ThemeProvider'
import { useUtility } from '../state/UtilityProvider'
import type { ThemeColors } from '../theme'
import { PAPER_BODY_FONT, PAPER_SERIF_FONT } from '../theme/paper'

const SOURCES: BalanceSourceId[] = ['card', 'elec', 'qingning', 'jingxiang']

export default function LowBalanceSettingsScreen() {
  const { colors, mode } = useTheme()
  const styles = useStyles()
  const insets = useSafeAreaInsets()
  const { card, elec } = useUtility()

  const [config, setConfig] = useState<LowBalanceConfig>(DEFAULT_LOW_BALANCE_CONFIG)
  const [draftThresholds, setDraftThresholds] = useState<Record<BalanceSourceId, string>>({
    card: '20',
    elec: '15',
    qingning: '5',
    jingxiang: '10',
  })
  const [cached, setCached] = useState<CachedBalanceMap>({})
  const [permStatus, setPermStatus] = useState<'granted' | 'denied' | 'undetermined'>('undetermined')
  const [checking, setChecking] = useState(false)

  const hydrate = useCallback(async () => {
    const [cfg, bal, perm] = await Promise.all([
      readLowBalanceConfig(),
      readCachedBalances(),
      getNotificationPermissionStatus(),
    ])
    setConfig(cfg)
    setDraftThresholds({
      card: String(cfg.rules.card.threshold),
      elec: String(cfg.rules.elec.threshold),
      qingning: String(cfg.rules.qingning.threshold),
      jingxiang: String(cfg.rules.jingxiang.threshold),
    })
    setCached(bal)
    setPermStatus(perm)
  }, [])

  useFocusEffect(
    useCallback(() => {
      void hydrate()
      return undefined
    }, [hydrate]),
  )

  const persist = async (next: LowBalanceConfig) => {
    setConfig(next)
    await saveLowBalanceConfig(next)
  }

  const toggleMaster = async (enabled: boolean) => {
    await persist({ ...config, enabled })
    if (enabled && permStatus !== 'granted') {
      const granted = await requestNotificationPermission()
      setPermStatus(granted ? 'granted' : 'denied')
    }
  }

  const toggleSource = async (source: BalanceSourceId, enabled: boolean) => {
    await persist({
      ...config,
      rules: {
        ...config.rules,
        [source]: { ...config.rules[source], enabled },
      },
    })
  }

  const updateThreshold = async (source: BalanceSourceId, raw: string) => {
    const cleaned = raw.replace(/[^0-9.]/g, '')
    setDraftThresholds((prev) => ({ ...prev, [source]: cleaned }))
    const num = Number.parseFloat(cleaned)
    if (Number.isFinite(num) && num >= 0 && num <= 9999) {
      await persist({
        ...config,
        rules: {
          ...config.rules,
          [source]: { ...config.rules[source], threshold: num },
        },
      })
    }
  }

  const handleRequestPerm = async () => {
    const granted = await requestNotificationPermission()
    setPermStatus(granted ? 'granted' : 'denied')
    showToast(granted ? '已开启系统本地通知权限' : '未获得系统通知权限，将使用应用内提醒兜底')
  }

  const handleManualCheck = async () => {
    if (checking) return
    setChecking(true)
    try {
      const res = await runLowBalanceCheck({
        cardBalance: card?.balance ?? null,
        elecSurplus: elec?.surplus ?? null,
        elecUnit: elec?.unit || '度',
        manual: true,
        refreshRemote: true,
      })
      const freshBal = await readCachedBalances()
      setCached(freshBal)
      if (res.hits.length === 0) {
        showToast('检查完成：当前已记录余额均高于设定阈值')
      } else if (!res.usedFallbackToast) {
        showToast(`发现 ${res.hits.length} 项余额偏低，已发送本地通知`)
      }
    } finally {
      setChecking(false)
    }
  }

  const iconForSource = (source: BalanceSourceId) => {
    if (source === 'card') return CreditCard
    if (source === 'elec') return Zap
    if (source === 'qingning') return Droplets
    return WashingMachine
  }

  const currentDisplayFor = (source: BalanceSourceId): string => {
    if (source === 'card' && typeof card?.balance === 'number') {
      return `当前 ¥${card.balance.toFixed(2)}`
    }
    if (source === 'elec' && typeof elec?.surplus === 'number') {
      const unit = elec.unit || '度'
      return `当前 ${elec.surplus.toFixed(unit === '元' ? 2 : 1)} ${unit}`
    }
    const entry = cached[source]
    if (entry && Number.isFinite(entry.value)) {
      return `最近记录 ${entry.value.toFixed(entry.unit === '元' ? 2 : 1)} ${entry.unit}`
    }
    return '暂无余额记录（打开对应页面后自动记录）'
  }

  return (
    <View style={styles.root}>
      <StatusBar style={mode === 'dark' ? 'light' : 'dark'} />
      <View style={[styles.topBar, { paddingTop: insets.top + 8 }]}>
        <PressableScale onPress={() => router.back()} style={styles.backBtn} hitSlop={8}>
          <ArrowLeft size={20} color={colors.text} />
        </PressableScale>
        <View style={{ flex: 1 }}>
          <Text style={styles.topTitle}>低余额提醒</Text>
          <Text style={styles.topSub}>校园卡 · 电费 · 青柠 · 净享自定义阈值本地提醒</Text>
        </View>
        <PressableScale
          onPress={() => void handleManualCheck()}
          disabled={checking}
          style={[styles.checkBtn, checking && { opacity: 0.6 }]}
        >
          {checking ? (
            <ActivityIndicator size="small" color={colors.onAccent} />
          ) : (
            <RefreshCw size={14} color={colors.onAccent} />
          )}
          <Text style={styles.checkBtnText}>{checking ? '检查中' : '立即检查'}</Text>
        </PressableScale>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(insets.bottom, 16) + 28 },
        ]}
      >
        <GlassSurface style={styles.card} contentStyle={styles.cardInner}>
          <View style={styles.rowBetween}>
            <View style={styles.rowLeft}>
              <View style={[styles.iconBox, { backgroundColor: colors.indigoSoft }]}>
                <BellRing size={18} color={colors.indigo} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.cardTitle}>开启低余额提醒</Text>
                <Text style={styles.cardSub}>
                  仅在打开 App 或回到前台时按 30 分钟节流检查，单项 12 小时内不重复打扰
                </Text>
              </View>
            </View>
            <AnimatedSwitch
              value={config.enabled}
              onValueChange={(v) => void toggleMaster(v)}
              accessibilityLabel="开启低余额提醒"
            />
          </View>

          <View style={[styles.permBanner, { backgroundColor: colors.surfaceAlt }]}>
            {permStatus === 'granted' ? (
              <>
                <CheckCircle2 size={15} color={colors.green} />
                <Text style={[styles.permText, { color: colors.text }]}>
                  系统通知权限已开启，低于阈值时将推送本地通知。
                </Text>
              </>
            ) : (
              <>
                <Bell size={15} color={colors.amber} />
                <Text style={styles.permText}>
                  尚未开启系统通知权限（仍会通过应用内轻提示提醒）。
                </Text>
                <PressableScale
                  onPress={() => void handleRequestPerm()}
                  style={[styles.permBtn, { backgroundColor: colors.indigoSoft }]}
                >
                  <Text style={[styles.permBtnText, { color: colors.indigo }]}>去授权</Text>
                </PressableScale>
              </>
            )}
          </View>
        </GlassSurface>

        {SOURCES.map((source) => {
          const meta = BALANCE_SOURCE_META[source]
          const rule = config.rules[source]
          const Icon = iconForSource(source)
          const unit = source === 'elec' ? elec?.unit || cached.elec?.unit || meta.defaultUnit : meta.defaultUnit

          return (
            <GlassSurface key={source} style={styles.card} contentStyle={styles.cardInner}>
              <View style={styles.rowBetween}>
                <View style={styles.rowLeft}>
                  <View style={[styles.iconBox, { backgroundColor: colors.indigoSoft }]}>
                    <Icon size={17} color={colors.indigo} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.cardTitle}>{meta.label}</Text>
                    <Text style={styles.cardSub}>{currentDisplayFor(source)}</Text>
                  </View>
                </View>
                <AnimatedSwitch
                  value={rule.enabled}
                  onValueChange={(v) => void toggleSource(source, v)}
                  accessibilityLabel={`开启${meta.label}低余额提醒`}
                />
              </View>

              <View style={styles.thresholdRow}>
                <Text style={styles.thresholdLabel}>低于以下余额时提醒：</Text>
                <View style={[styles.inputWrap, { backgroundColor: colors.surfaceAlt }]}>
                  <TextInput
                    value={draftThresholds[source]}
                    onChangeText={(t) => void updateThreshold(source, t)}
                    keyboardType="decimal-pad"
                    style={styles.thresholdInput}
                    placeholder={String(rule.threshold)}
                    placeholderTextColor={colors.subtle}
                  />
                  <Text style={styles.unitText}>{unit}</Text>
                </View>
              </View>

              <View style={styles.presetRow}>
                {meta.presets.map((val) => {
                  const active = rule.threshold === val
                  return (
                    <PressableScale
                      key={val}
                      onPress={() => void updateThreshold(source, String(val))}
                      style={[
                        styles.presetChip,
                        {
                          backgroundColor: active ? colors.indigo : colors.surfaceAlt,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.presetText,
                          { color: active ? colors.onAccent : colors.muted },
                        ]}
                      >
                        {val} {unit}
                      </Text>
                    </PressableScale>
                  )
                })}
              </View>
            </GlassSurface>
          )
        })}

        <GlassSurface style={styles.card} contentStyle={styles.cardInner}>
          <View style={styles.noteRow}>
            <ShieldCheck size={15} color={colors.green} />
            <Text style={styles.noteText}>
              省电与隐私说明：本功能不启后台常驻服务、不申请自启动或保活权限，只在你主动打开或切回常院通时轻量检查，余额阈值和缓存仅存于本机。
            </Text>
          </View>
        </GlassSurface>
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
    checkBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      height: 36,
      paddingHorizontal: 13,
      borderRadius: 999,
      backgroundColor: colors.indigo,
    },
    checkBtnText: {
      color: colors.onAccent,
      fontSize: 12,
      fontWeight: '700',
    },
    scrollContent: {
      paddingHorizontal: 16,
      paddingTop: 4,
      gap: 12,
    },
    card: {
      borderRadius: 22,
    },
    cardInner: {
      padding: 16,
    },
    rowBetween: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 10,
    },
    rowLeft: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 11,
      minWidth: 0,
    },
    iconBox: {
      width: 38,
      height: 38,
      borderRadius: 14,
      alignItems: 'center',
      justifyContent: 'center',
    },
    cardTitle: {
      color: colors.text,
      fontSize: 14.5,
      fontWeight: '800',
    },
    cardSub: {
      marginTop: 2,
      color: colors.muted,
      fontSize: 11.5,
      lineHeight: 16,
    },
    permBanner: {
      marginTop: 12,
      borderRadius: 14,
      paddingHorizontal: 12,
      paddingVertical: 10,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    permText: {
      flex: 1,
      color: colors.muted,
      fontSize: 11.5,
      lineHeight: 16,
    },
    permBtn: {
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: 999,
    },
    permBtnText: {
      fontSize: 11.5,
      fontWeight: '700',
    },
    thresholdRow: {
      marginTop: 12,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 10,
    },
    thresholdLabel: {
      color: colors.text,
      fontSize: 12.5,
      fontWeight: '600',
    },
    inputWrap: {
      flexDirection: 'row',
      alignItems: 'center',
      borderRadius: 12,
      paddingHorizontal: 12,
      height: 36,
      minWidth: 96,
      gap: 4,
    },
    thresholdInput: {
      minWidth: 44,
      color: colors.text,
      fontSize: 14,
      fontWeight: '700',
      textAlign: 'right',
      paddingVertical: 0,
    },
    unitText: {
      color: colors.muted,
      fontSize: 12,
      fontWeight: '600',
    },
    presetRow: {
      marginTop: 10,
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
    },
    presetChip: {
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: 999,
    },
    presetText: {
      fontSize: 11.5,
      fontWeight: '700',
    },
    noteRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 8,
    },
    noteText: {
      flex: 1,
      color: colors.muted,
      fontSize: 11.5,
      lineHeight: 17,
    },
  })
}

function useStyles() {
  const { colors } = useTheme()
  return useMemo(() => createStyles(colors), [colors])
}
