import AsyncStorage from '@react-native-async-storage/async-storage'
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Cloud,
  Download,
  ExternalLink,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react-native'
import {
  ActivityIndicator,
  Linking,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { IS_TEST_BUILD } from '../services/update'
import { useApp } from '../state/AppProvider'
import { useTheme } from '../state/ThemeProvider'
import type { ThemeColors } from '../theme'
import { parseUpdateMarkdown, type UpdateInlineSpan } from '../utils/updateNotes'
import { PressableScale } from './PressableScale'
import { showToast } from './Toast'

const DISMISS_KEY = 'cyt.update.dismissed.v1'

function formatSize(bytes: number): string {
  if (!bytes) return ''
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    overlay: {
      flex: 1,
      justifyContent: 'flex-end',
      backgroundColor: colors.overlay,
    },
    sheet: {
      width: '100%',
      maxHeight: '92%',
      borderTopLeftRadius: 30,
      borderTopRightRadius: 30,
      backgroundColor: colors.surface,
      paddingHorizontal: 22,
      paddingTop: 12,
      boxShadow: '0px -10px 30px rgba(35,25,24,0.22)',
    },
    handle: {
      alignSelf: 'center',
      width: 36,
      height: 4,
      borderRadius: 999,
      backgroundColor: colors.subtle,
      opacity: 0.45,
      marginBottom: 14,
    },
    head: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 14,
    },
    icon: {
      width: 48,
      height: 48,
      borderRadius: 999,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.indigoSoft,
    },
    headText: {
      flex: 1,
      minWidth: 0,
    },
    title: {
      color: colors.text,
      fontSize: 20,
      fontFamily: 'sans-serif',
      fontWeight: '800',
      letterSpacing: -0.3,
    },
    versionArrow: {
      marginTop: 3,
      color: colors.indigo,
      fontSize: 13.5,
      fontFamily: 'sans-serif-medium',
      fontWeight: '700',
    },
    close: {
      width: 34,
      height: 34,
      borderRadius: 999,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.surfaceAlt,
    },
    metaRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
      marginTop: 12,
    },
    metaPill: {
      paddingHorizontal: 11,
      paddingVertical: 4.5,
      borderRadius: 999,
      backgroundColor: colors.surfaceAlt,
    },
    metaPillAccent: {
      backgroundColor: colors.indigoSoft,
    },
    metaText: {
      color: colors.muted,
      fontSize: 11.5,
      fontFamily: 'sans-serif-medium',
      fontWeight: '700',
    },
    metaTextAccent: {
      color: colors.indigo,
    },
    notesCard: {
      marginTop: 12,
      flexShrink: 1,
      borderRadius: 22,
      backgroundColor: colors.surfaceAlt,
      paddingHorizontal: 16,
      paddingTop: 12,
    },
    notesContent: {
      paddingBottom: 16,
    },
    headingRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      marginTop: 10,
      marginBottom: 4,
    },
    headingRowFirst: {
      marginTop: 2,
    },
    headingBar: {
      width: 3.5,
      height: 14,
      borderRadius: 999,
      backgroundColor: colors.indigo,
    },
    headingText: {
      color: colors.text,
      fontSize: 14,
      fontFamily: 'sans-serif-medium',
      fontWeight: '800',
    },
    noteRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 9,
      paddingVertical: 4,
    },
    noteRowNested: {
      paddingLeft: 14,
    },
    dot: {
      width: 6,
      height: 6,
      marginTop: 7,
      borderRadius: 3,
      backgroundColor: colors.indigo,
    },
    dotNested: {
      width: 5,
      height: 5,
      marginTop: 7.5,
      borderRadius: 2.5,
      backgroundColor: colors.muted,
      opacity: 0.7,
    },
    noteText: {
      flex: 1,
      color: colors.text,
      fontSize: 13,
      fontFamily: 'sans-serif',
      lineHeight: 20,
    },
    noteParagraph: {
      color: colors.text,
      fontSize: 13,
      fontFamily: 'sans-serif',
      lineHeight: 20,
      paddingVertical: 3.5,
    },
    spanBold: {
      fontWeight: '700',
      color: colors.text,
    },
    spanCode: {
      fontFamily: 'monospace',
      fontSize: 12,
      color: colors.indigo,
    },
    permission: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 8,
      marginTop: 12,
      paddingHorizontal: 12,
      paddingVertical: 9,
      borderRadius: 16,
      backgroundColor: colors.surfaceAlt,
    },
    permissionText: {
      flex: 1,
      color: colors.muted,
      fontSize: 11,
      fontFamily: 'sans-serif',
      lineHeight: 16,
    },
    progressBox: {
      marginTop: 14,
    },
    progressHead: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    progressText: {
      color: colors.muted,
      fontSize: 12,
      fontFamily: 'sans-serif-medium',
      fontWeight: '600',
    },
    progressTrack: {
      height: 7,
      marginTop: 8,
      borderRadius: 999,
      backgroundColor: colors.surfaceAlt,
      overflow: 'hidden',
    },
    progressBar: {
      height: '100%',
      borderRadius: 999,
      backgroundColor: colors.indigo,
    },
    installedText: {
      marginTop: 12,
      color: colors.green,
      fontSize: 12,
      fontFamily: 'sans-serif-medium',
      lineHeight: 18,
      fontWeight: '600',
    },
    errorBox: {
      marginTop: 12,
      padding: 11,
      borderRadius: 16,
      backgroundColor: colors.redSoft,
    },
    errorText: {
      color: colors.red,
      fontSize: 12,
      fontFamily: 'sans-serif',
      lineHeight: 17,
      fontWeight: '600',
    },
    actionsCol: {
      marginTop: 16,
      gap: 10,
    },
    primaryBtn: {
      height: 48,
      borderRadius: 999,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      backgroundColor: colors.indigo,
    },
    primaryBtnText: {
      color: colors.onAccent,
      fontSize: 14,
      fontFamily: 'sans-serif-medium',
      fontWeight: '700',
    },
    quarkBtn: {
      height: 46,
      borderRadius: 999,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      backgroundColor: colors.indigoSoft,
    },
    quarkBtnText: {
      color: colors.indigo,
      fontSize: 13.5,
      fontFamily: 'sans-serif-medium',
      fontWeight: '700',
    },
    laterBtn: {
      height: 38,
      borderRadius: 999,
      alignItems: 'center',
      justifyContent: 'center',
    },
    laterText: {
      color: colors.muted,
      fontSize: 12.5,
      fontFamily: 'sans-serif-medium',
      fontWeight: '600',
    },
  })
}

function useStyles() {
  const { colors } = useTheme()
  return useMemo(() => createStyles(colors), [colors])
}

/**
 * 与微信通知进化同款的 Material 3 Expressive 更新底部抽屉：
 * 检查到新版本后，支持选择「GitHub Release 更新（App 内下载安装）」或「前往夸克网盘」跳转下载。
 */
export function UpdateDialog() {
  const { update } = useApp()
  const { colors } = useTheme()
  const styles = useStyles()
  const insets = useSafeAreaInsets()
  const { height: windowHeight } = useWindowDimensions()
  const [dismissed, setDismissed] = useState<number | null | undefined>(undefined)
  const [installedVersion, setInstalledVersion] = useState<number | null>(null)
  const [forceShownTick, setForceShownTick] = useState(0)
  const lastManualTickRef = useRef(0)

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        const raw = await AsyncStorage.getItem(DISMISS_KEY)
        const parsed = raw ? Number.parseInt(raw, 10) : NaN
        if (!cancelled) setDismissed(Number.isFinite(parsed) ? parsed : null)
      } catch {
        if (!cancelled) setDismissed(null)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [])

  // 用户在“我的”页手动点击检查更新时，即使之前忽略过该版本也重新弹出底部抽屉
  useEffect(() => {
    if (update.manualPromptTick > lastManualTickRef.current) {
      lastManualTickRef.current = update.manualPromptTick
      setForceShownTick(update.manualPromptTick)
    }
  }, [update.manualPromptTick])

  const latest = update.info?.available ? update.info.latest : null
  const installed = Boolean(latest && installedVersion === latest.versionCode)
  const manuallyOpened = forceShownTick > 0
  const visible = Boolean(
    latest &&
      dismissed !== undefined &&
      (manuallyOpened || dismissed !== latest.versionCode),
  )

  if (!latest || !visible) return null

  const noteBlocks = parseUpdateMarkdown(latest.notes)
  const notesMaxHeight = Math.min(440, Math.max(260, Math.round(windowHeight * 0.44)))
  const current = update.info?.currentVersionName ?? ''
  const quarkUrl = (latest.quarkUrl ?? '').trim()

  const renderSpans = (spans: UpdateInlineSpan[]) =>
    spans.map((span, idx) => {
      if (span.type === 'bold') {
        return (
          <Text key={idx} style={styles.spanBold}>
            {span.text}
          </Text>
        )
      }
      if (span.type === 'code') {
        return (
          <Text key={idx} style={styles.spanCode}>
            {span.text}
          </Text>
        )
      }
      return <Text key={idx}>{span.text}</Text>
    })

  const dismiss = () => {
    setForceShownTick(0)
    setDismissed(latest.versionCode)
    void AsyncStorage.setItem(DISMISS_KEY, String(latest.versionCode)).catch(
      () => undefined,
    )
  }

  const startGithubInstall = async () => {
    if (update.downloading) return
    try {
      await update.downloadAndInstall(latest)
      setInstalledVersion(latest.versionCode)
    } catch {
      /* 错误会显示在 update.error */
    }
  }

  const openQuarkDrive = async () => {
    const target = quarkUrl || 'https://pan.quark.cn/'
    if (!quarkUrl) {
      showToast('当前版本未附带夸克专属链接，已打开夸克网盘')
    }
    try {
      await Linking.openURL(target)
    } catch {
      showToast('无法打开夸克网盘链接，请检查浏览器或夸克 App')
    }
  }

  return (
    <Modal
      visible
      transparent
      animationType="slide"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={() => {
        if (!update.downloading && !latest.force) dismiss()
      }}
    >
      <View style={styles.overlay}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={() => {
            if (!update.downloading && !latest.force) dismiss()
          }}
        />
        <View
          style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 12) + 14 }]}
          accessibilityViewIsModal
        >
          <View style={styles.handle} />

          <View style={styles.head}>
            <View style={styles.icon}>
              <Sparkles size={22} color={colors.indigo} />
            </View>
            <View style={styles.headText}>
              <Text style={styles.title}>
                {IS_TEST_BUILD ? '发现预发布更新' : '发现新版本'}
              </Text>
              <Text style={styles.versionArrow}>
                {current ? `v${current.replace(/^v/i, '')}  →  ` : ''}v{latest.versionName}
              </Text>
            </View>
            {!update.downloading && !latest.force && !installed ? (
              <PressableScale
                onPress={dismiss}
                style={styles.close}
                hitSlop={8}
                accessibilityLabel="关闭更新弹窗"
              >
                <X size={16} color={colors.muted} />
              </PressableScale>
            ) : null}
          </View>

          <View style={styles.metaRow}>
            <View style={[styles.metaPill, styles.metaPillAccent]}>
              <Text style={[styles.metaText, styles.metaTextAccent]}>
                {IS_TEST_BUILD ? '预发布版' : '正式版'}
              </Text>
            </View>
            <View style={styles.metaPill}>
              <Text style={styles.metaText}>
                {latest.viaMirror ? '国内镜像' : 'GitHub 直连'}
              </Text>
            </View>
            {latest.size ? (
              <View style={styles.metaPill}>
                <Text style={styles.metaText}>{formatSize(latest.size)}</Text>
              </View>
            ) : null}
          </View>

          {noteBlocks.length > 0 ? (
            <ScrollView
              style={[styles.notesCard, { maxHeight: notesMaxHeight }]}
              contentContainerStyle={styles.notesContent}
              showsVerticalScrollIndicator
              nestedScrollEnabled
            >
              {noteBlocks.map((block, index) => {
                if (block.type === 'heading') {
                  return (
                    <View
                      key={`h-${index}`}
                      style={[styles.headingRow, index === 0 && styles.headingRowFirst]}
                    >
                      <View style={styles.headingBar} />
                      <Text style={styles.headingText}>{block.text}</Text>
                    </View>
                  )
                }
                if (block.type === 'bullet') {
                  return (
                    <View
                      key={`b-${index}`}
                      style={[styles.noteRow, block.indent > 0 && styles.noteRowNested]}
                    >
                      <View style={block.indent > 0 ? styles.dotNested : styles.dot} />
                      <Text style={styles.noteText}>{renderSpans(block.spans)}</Text>
                    </View>
                  )
                }
                return (
                  <Text key={`p-${index}`} style={styles.noteParagraph}>
                    {renderSpans(block.spans)}
                  </Text>
                )
              })}
            </ScrollView>
          ) : null}

          <View style={styles.permission}>
            <ShieldCheck size={14} color={colors.muted} />
            <Text style={styles.permissionText}>
              可选择 GitHub Release 应用内下载并校验完整性安装，或直接跳转夸克网盘高速下载安装包。
            </Text>
          </View>

          {update.downloading ? (
            <View style={styles.progressBox}>
              <View style={styles.progressHead}>
                <ActivityIndicator size="small" color={colors.indigo} />
                <Text style={styles.progressText}>
                  正在从 GitHub Release 下载更新 {update.progress}%
                </Text>
              </View>
              <View style={styles.progressTrack}>
                <View
                  style={[styles.progressBar, { width: `${update.progress}%` }]}
                />
              </View>
            </View>
          ) : null}

          {installed ? (
            <Text style={styles.installedText}>
              安装程序已打开，请按系统提示完成安装；安装完成后重新打开常院通即可。
            </Text>
          ) : null}

          {update.error && !update.downloading ? (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>{update.error}</Text>
            </View>
          ) : null}

          {!update.downloading ? (
            <View style={styles.actionsCol}>
              {installed ? (
                <PressableScale onPress={dismiss} style={styles.primaryBtn}>
                  <Text style={styles.primaryBtnText}>完成</Text>
                </PressableScale>
              ) : (
                <>
                  <PressableScale
                    onPress={() => void startGithubInstall()}
                    style={styles.primaryBtn}
                  >
                    <Download size={16} color={colors.onAccent} />
                    <Text style={styles.primaryBtnText}>
                      {update.error ? '重试 GitHub Release 更新' : 'GitHub Release 更新'}
                    </Text>
                  </PressableScale>

                  <PressableScale
                    onPress={() => void openQuarkDrive()}
                    style={styles.quarkBtn}
                  >
                    <Cloud size={16} color={colors.indigo} />
                    <Text style={styles.quarkBtnText}>前往夸克网盘下载</Text>
                    <ExternalLink size={14} color={colors.indigo} />
                  </PressableScale>
                </>
              )}

              {!latest.force && !installed ? (
                <PressableScale onPress={dismiss} style={styles.laterBtn}>
                  <Text style={styles.laterText}>暂不更新</Text>
                </PressableScale>
              ) : null}
            </View>
          ) : null}
        </View>
      </View>
    </Modal>
  )
}
