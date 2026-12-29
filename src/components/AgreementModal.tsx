import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { PressableScale } from './PressableScale'
import {
  ActivityIndicator,
  BackHandler,
  Linking,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { appAlert } from './AppDialog'
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ExternalLink,
  FileText,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react-native'
import { useTheme } from '../state/ThemeProvider'
import type { ThemeColors } from '../theme'
import { LEGAL_VERSION } from '../constants/legal'
import {
  LEGAL_DOC_METAS,
  fetchLegalDocument,
  getCachedLegalDocument,
  getLegalDocMeta,
  type LegalDocId,
  type LegalDocument,
} from '../services/legal'

export const AGREEMENT_VERSION = LEGAL_VERSION
export const AGREEMENT_KEY = 'hgt.legal.v1'

const DOC_ICONS: Record<LegalDocId, typeof FileText> = {
  terms: FileText,
  privacy: ShieldCheck,
  disclaimer: ShieldAlert,
}

export function AgreementModal({ onAgree }: { onAgree: () => void }) {
  const { colors } = useTheme()
  const styles = useStyles()
  const insets = useSafeAreaInsets()
  const [activeDoc, setActiveDoc] = useState<LegalDocId>('terms')
  const [readDocs, setReadDocs] = useState<LegalDocId[]>([])
  const [docs, setDocs] = useState<Partial<Record<LegalDocId, LegalDocument>>>(() => {
    const initial: Partial<Record<LegalDocId, LegalDocument>> = {}
    for (const m of LEGAL_DOC_METAS) {
      const cached = getCachedLegalDocument(m.id)
      if (cached) initial[m.id] = cached
    }
    return initial
  })
  const [loadingMap, setLoadingMap] = useState<Partial<Record<LegalDocId, boolean>>>({})
  const [errorMap, setErrorMap] = useState<Partial<Record<LegalDocId, string>>>({})
  const contentHeightRef = useRef(0)
  const viewportHeightRef = useRef(0)

  const doc = docs[activeDoc] ?? null
  const activeMeta = getLegalDocMeta(activeDoc)
  const isLoading = Boolean(loadingMap[activeDoc]) || (!doc && !errorMap[activeDoc])
  const activeError = errorMap[activeDoc] ?? null
  const allRead = readDocs.length === LEGAL_DOC_METAS.length

  const loadOne = useCallback(async (id: LegalDocId, forceRefresh = false) => {
    if (!forceRefresh && getCachedLegalDocument(id)) {
      const cached = getCachedLegalDocument(id)!
      setDocs((prev) => ({ ...prev, [id]: cached }))
      setErrorMap((prev) => {
        const next = { ...prev }
        delete next[id]
        return next
      })
      return
    }
    setLoadingMap((prev) => ({ ...prev, [id]: true }))
    setErrorMap((prev) => {
      const next = { ...prev }
      delete next[id]
      return next
    })
    try {
      const fetched = await fetchLegalDocument(id, { forceRefresh })
      setDocs((prev) => ({ ...prev, [id]: fetched }))
    } catch (err) {
      setErrorMap((prev) => ({
        ...prev,
        [id]: err instanceof Error ? err.message : '拉取官网声明失败，请检查网络后重试。',
      }))
    } finally {
      setLoadingMap((prev) => ({ ...prev, [id]: false }))
    }
  }, [])

  useEffect(() => {
    for (const meta of LEGAL_DOC_METAS) {
      void loadOne(meta.id)
    }
  }, [loadOne])

  const evaluateBottom = (offsetY: number) => {
    if (!doc) return
    const contentHeight = contentHeightRef.current
    const viewportHeight = viewportHeightRef.current
    if (contentHeight > 0 && viewportHeight > 0 && contentHeight - offsetY - viewportHeight <= 28) {
      setReadDocs((prev) => (prev.includes(activeDoc) ? prev : [...prev, activeDoc]))
    }
  }

  const switchDoc = (id: LegalDocId) => {
    if (id === activeDoc) return
    contentHeightRef.current = 0
    viewportHeightRef.current = 0
    setActiveDoc(id)
    if (!docs[id] && !loadingMap[id]) {
      void loadOne(id)
    }
  }

  const confirmExit = () => {
    appAlert(
      '不同意协议与隐私政策',
      '如您不同意《用户协议》《隐私政策》或《风险告知与免责声明》，请退出并停止使用本应用；您也可以直接卸载本应用。',
      [
        { text: '返回阅读', style: 'cancel' },
        {
          text: '退出应用',
          style: 'destructive',
          onPress: () => BackHandler.exitApp(),
        },
      ],
    )
  }

  return (
    <Modal
      visible
      animationType="fade"
      statusBarTranslucent
      onRequestClose={() => undefined}
    >
      <View
        style={[
          styles.root,
          {
            backgroundColor: colors.background,
            paddingTop: insets.top + 8,
            paddingBottom: Math.max(insets.bottom, 12) + 8,
          },
        ]}
      >
        <View style={styles.header}>
          <View style={styles.headerIcon}>
            <FileText size={20} color={colors.indigo} />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.title}>用户协议、隐私政策与免责声明</Text>
            <Text style={styles.subtitle} numberOfLines={1}>
              {doc?.meta || '实时拉取自 huimaotech.com · 首次使用必读'}
            </Text>
          </View>
          <View style={styles.badge}>
            <Text style={styles.badgeText}>重要</Text>
          </View>
        </View>

        <View style={styles.notice}>
          <ShieldAlert size={15} color={colors.amber} />
          <Text style={styles.noticeText}>
            本应用为个人非官方工具，请在完整阅读三份官网声明的全部内容并滑动至每份文件底部后，再决定是否同意。
          </Text>
        </View>

        <View style={styles.tabs}>
          {LEGAL_DOC_METAS.map((item) => {
            const Icon = DOC_ICONS[item.id]
            const active = item.id === activeDoc
            const read = readDocs.includes(item.id)
            return (
              <PressableScale
                key={item.id}
                onPress={() => switchDoc(item.id)}
                style={[styles.tab, active && styles.tabActive]}
              >
                {read ? (
                  <Check size={12} color={active ? colors.onAccent : colors.green} />
                ) : (
                  <Icon size={12} color={active ? colors.onAccent : colors.muted} />
                )}
                <Text style={[styles.tabText, active && styles.tabTextActive]}>
                  {item.label}
                </Text>
              </PressableScale>
            )
          })}
        </View>

        <View style={styles.scrollWrap}>
          {isLoading ? (
            <View style={styles.stateBox}>
              <ActivityIndicator size="small" color={colors.indigo} />
              <Text style={styles.stateTitle}>正在从官网加载《{activeMeta.label}》…</Text>
              <Text style={styles.stateSub}>{activeMeta.url.replace(/^https?:\/\//, '')}</Text>
            </View>
          ) : activeError || !doc ? (
            <View style={styles.stateBox}>
              <AlertTriangle size={24} color={colors.amber} />
              <Text style={styles.stateTitle}>拉取官网声明失败</Text>
              <Text style={styles.stateSub}>{activeError || '请检查网络连接后重试。'}</Text>
              <View style={styles.stateActions}>
                <PressableScale
                  onPress={() => void loadOne(activeDoc, true)}
                  style={styles.retryBtn}
                >
                  <RefreshCw size={14} color={colors.onAccent} />
                  <Text style={styles.retryBtnText}>重新加载</Text>
                </PressableScale>
                <PressableScale
                  onPress={() => void Linking.openURL(activeMeta.url)}
                  style={styles.linkBtn}
                >
                  <ExternalLink size={14} color={colors.indigo} />
                  <Text style={styles.linkBtnText}>官网查看</Text>
                </PressableScale>
              </View>
            </View>
          ) : (
            <ScrollView
              key={activeDoc}
              style={styles.scroll}
              contentContainerStyle={styles.scrollContent}
              showsVerticalScrollIndicator
              scrollEventThrottle={16}
              onLayout={(e) => {
                viewportHeightRef.current = e.nativeEvent.layout.height
                evaluateBottom(0)
              }}
              onContentSizeChange={(_, h) => {
                contentHeightRef.current = h
                evaluateBottom(0)
              }}
              onScroll={(e) => {
                evaluateBottom(e.nativeEvent.contentOffset.y)
              }}
            >
              <Text style={styles.docTitle}>{doc.title}</Text>
              {doc.meta ? <Text style={styles.docMeta}>{doc.meta}</Text> : null}
              {doc.intro ? <Text style={styles.preamble}>{doc.intro}</Text> : null}
              {doc.sections.map((section, sIdx) => (
                <View key={`${sIdx}-${section.title}`} style={styles.section}>
                  {section.title ? <Text style={styles.sectionTitle}>{section.title}</Text> : null}
                  {section.paragraphs.map((paragraph, pIdx) => (
                    <Text key={pIdx} style={styles.paragraph}>
                      {paragraph}
                    </Text>
                  ))}
                </View>
              ))}
              <View style={styles.endMark}>
                <View style={styles.endLine} />
                <Text style={styles.endText}>— {doc.label}正文结束 —</Text>
                <View style={styles.endLine} />
              </View>
            </ScrollView>
          )}
        </View>

        <View style={styles.footer}>
          <View style={styles.stateRow}>
            {allRead ? (
              <>
                <Check size={14} color={colors.green} />
                <Text style={[styles.stateText, { color: colors.green }]}>
                  已完整阅读全部 3 份文件，可以同意
                </Text>
              </>
            ) : (
              <>
                <ChevronDown size={14} color={colors.muted} />
                <Text style={styles.stateText}>
                  已阅读 {readDocs.length}/3 份，请切换上方标签并分别滑动至底部
                </Text>
              </>
            )}
          </View>
          <View style={styles.actions}>
            <PressableScale onPress={confirmExit} style={styles.declineBtn}>
              <Text style={styles.declineText}>不同意并退出</Text>
            </PressableScale>
            <PressableScale
              onPress={onAgree}
              disabled={!allRead}
              style={[styles.agreeBtn, !allRead && styles.agreeBtnDisabled]}
            >
              <Check size={16} color="#fff" />
              <Text style={styles.agreeText}>我已阅读并同意</Text>
            </PressableScale>
          </View>
        </View>
      </View>
    </Modal>
  )
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    root: { flex: 1, paddingHorizontal: 14 },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      paddingHorizontal: 4,
      paddingBottom: 10,
    },
    headerIcon: {
      width: 42,
      height: 42,
      borderRadius: 14,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.indigoSoft,
    },
    title: { color: colors.text, fontSize: 16.5, fontWeight: '800' },
    subtitle: { marginTop: 3, color: colors.muted, fontSize: 9, lineHeight: 13 },
    badge: {
      paddingHorizontal: 8,
      height: 24,
      borderRadius: 999,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.redSoft,
    },
    badgeText: { color: colors.red, fontSize: 10, fontWeight: '800' },
    notice: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 8,
      marginBottom: 9,
      padding: 10,
      borderRadius: 14,
      backgroundColor: colors.amber + '22',
    },
    noticeText: { flex: 1, color: colors.amber, fontSize: 10, lineHeight: 16, fontWeight: '600' },
    tabs: {
      flexDirection: 'row',
      gap: 6,
      marginBottom: 9,
    },
    tab: {
      flex: 1,
      height: 34,
      borderRadius: 11,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 4,
      backgroundColor: colors.surface,
    },
    tabActive: { backgroundColor: colors.indigo },
    tabText: { color: colors.muted, fontSize: 10.5, fontWeight: '800' },
    tabTextActive: { color: colors.onAccent },
    scrollWrap: {
      flex: 1,
      borderRadius: 20,
      overflow: 'hidden',
      backgroundColor: colors.surface,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.line,
    },
    stateBox: {
      flex: 1,
      paddingHorizontal: 22,
      alignItems: 'center',
      justifyContent: 'center',
      gap: 10,
    },
    stateTitle: {
      color: colors.text,
      fontSize: 14,
      fontWeight: '700',
      textAlign: 'center',
    },
    stateSub: {
      color: colors.muted,
      fontSize: 11.5,
      lineHeight: 18,
      textAlign: 'center',
    },
    stateActions: {
      flexDirection: 'row',
      gap: 10,
      marginTop: 6,
    },
    retryBtn: {
      height: 38,
      paddingHorizontal: 16,
      borderRadius: 12,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      backgroundColor: colors.indigo,
    },
    retryBtnText: { color: colors.onAccent, fontSize: 12, fontWeight: '700' },
    linkBtn: {
      height: 38,
      paddingHorizontal: 14,
      borderRadius: 12,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      backgroundColor: colors.indigoSoft,
    },
    linkBtnText: { color: colors.indigo, fontSize: 12, fontWeight: '700' },
    scroll: { flex: 1 },
    scrollContent: { paddingHorizontal: 15, paddingVertical: 14 },
    docTitle: {
      color: colors.text,
      fontSize: 15,
      fontFamily: 'sans-serif',
      fontWeight: '800',
      marginBottom: 4,
    },
    docMeta: {
      color: colors.subtle,
      fontSize: 10.5,
      marginBottom: 10,
    },
    preamble: {
      color: colors.text,
      fontSize: 11.5,
      fontFamily: 'sans-serif',
      lineHeight: 20,
      fontWeight: '700',
      paddingBottom: 4,
    },
    section: { marginTop: 14 },
    sectionTitle: {
      color: colors.text,
      fontSize: 12.5,
      fontFamily: 'sans-serif',
      fontWeight: '800',
      lineHeight: 19,
      marginBottom: 6,
    },
    paragraph: {
      color: colors.muted,
      fontSize: 11,
      fontFamily: 'sans-serif',
      lineHeight: 19.5,
      marginBottom: 7,
      textAlign: 'justify',
    },
    endMark: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      marginTop: 18,
      marginBottom: 6,
    },
    endLine: { flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: colors.line },
    endText: { color: colors.subtle, fontSize: 9.5, fontWeight: '700' },
    footer: { paddingTop: 10 },
    stateRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      marginBottom: 8,
    },
    stateText: { color: colors.muted, fontSize: 10, fontWeight: '700' },
    actions: { flexDirection: 'row', gap: 8 },
    declineBtn: {
      flex: 0.78,
      height: 48,
      borderRadius: 15,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.surfaceAlt,
    },
    declineText: { color: colors.muted, fontSize: 12, fontWeight: '800' },
    agreeBtn: {
      flex: 1.22,
      height: 48,
      borderRadius: 15,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      backgroundColor: colors.indigo,
    },
    agreeBtnDisabled: { backgroundColor: colors.subtle, opacity: 0.5 },
    agreeText: { color: colors.onAccent, fontSize: 13, fontWeight: '800' },
  })
}

function useStyles() {
  const { colors } = useTheme()
  return useMemo(() => createStyles(colors), [colors])
}
