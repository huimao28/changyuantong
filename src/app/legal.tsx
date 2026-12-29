import { useCallback, useEffect, useMemo, useState } from 'react'
import { router, useLocalSearchParams } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  ExternalLink,
  FileText,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react-native'
import {
  ActivityIndicator,
  Linking,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { PressableScale } from '../components/PressableScale'
import {
  LEGAL_DOC_METAS,
  fetchLegalDocument,
  getCachedLegalDocument,
  getLegalDocMeta,
  type LegalDocId,
  type LegalDocument,
} from '../services/legal'
import { useTheme } from '../state/ThemeProvider'
import type { ThemeColors } from '../theme'

const DOC_ICONS: Record<LegalDocId, typeof FileText> = {
  terms: FileText,
  privacy: ShieldCheck,
  disclaimer: ShieldAlert,
}

function parseDoc(value: string | string[] | undefined): LegalDocId {
  const raw = Array.isArray(value) ? value[0] : value
  if (raw === 'terms' || raw === 'privacy' || raw === 'disclaimer') return raw
  return 'terms'
}

export default function LegalScreen() {
  const params = useLocalSearchParams<{ doc?: string }>()
  const { colors, mode } = useTheme()
  const styles = useStyles()
  const insets = useSafeAreaInsets()
  const [activeDoc, setActiveDoc] = useState<LegalDocId>(() => parseDoc(params.doc))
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

  const activeMeta = getLegalDocMeta(activeDoc)
  const doc = docs[activeDoc] ?? null
  const error = errorMap[activeDoc] ?? null
  const loading = Boolean(loadingMap[activeDoc]) || (!doc && !error)

  const loadDoc = useCallback(async (id: LegalDocId, forceRefresh = false) => {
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
    if (docs[activeDoc]) return
    let active = true
    void fetchLegalDocument(activeDoc)
      .then((fetched) => {
        if (!active) return
        setDocs((prev) => ({ ...prev, [activeDoc]: fetched }))
        setErrorMap((prev) => {
          const next = { ...prev }
          delete next[activeDoc]
          return next
        })
      })
      .catch((err) => {
        if (!active) return
        setErrorMap((prev) => ({
          ...prev,
          [activeDoc]: err instanceof Error ? err.message : '拉取官网声明失败，请检查网络后重试。',
        }))
      })
      .finally(() => {
        if (active) setLoadingMap((prev) => ({ ...prev, [activeDoc]: false }))
      })
    return () => {
      active = false
    }
  }, [activeDoc, docs])

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <StatusBar style={mode === 'dark' ? 'light' : 'dark'} />
      <View
        style={[
          styles.header,
          {
            backgroundColor: colors.surface,
            borderBottomColor: colors.line,
            paddingTop: insets.top + 8,
          },
        ]}
      >
        <PressableScale
          onPress={() => {
            if (router.canGoBack()) router.back()
            else router.replace('/(tabs)/profile')
          }}
          hitSlop={10}
          style={styles.backBtn}
        >
          <ArrowLeft size={20} color={colors.text} />
        </PressableScale>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.headerTitle}>协议与隐私</Text>
          <Text style={styles.headerSub} numberOfLines={1}>
            {doc?.meta || '实时同步自 huimaotech.com 官网'}
          </Text>
        </View>
        <PressableScale
          onPress={() => void loadDoc(activeDoc, true)}
          disabled={loading}
          hitSlop={10}
          style={[styles.backBtn, loading && { opacity: 0.45 }]}
          accessibilityLabel="刷新官网声明"
        >
          <RefreshCw size={17} color={colors.indigo} />
        </PressableScale>
      </View>

      <View
        style={[
          styles.tabsWrap,
          { backgroundColor: colors.surface, borderBottomColor: colors.line },
        ]}
      >
        {LEGAL_DOC_METAS.map((item) => {
          const Icon = DOC_ICONS[item.id]
          const active = item.id === activeDoc
          return (
            <PressableScale
              key={item.id}
              onPress={() => setActiveDoc(item.id)}
              style={[styles.tab, active && styles.tabActive]}
            >
              <Icon size={13} color={active ? colors.onAccent : colors.muted} />
              <Text style={[styles.tabText, active && styles.tabTextActive]}>
                {item.label}
              </Text>
            </PressableScale>
          )
        })}
      </View>

      <ScrollView
        key={activeDoc}
        style={styles.scroll}
        contentContainerStyle={{
          paddingHorizontal: 16,
          paddingTop: 14,
          paddingBottom: insets.bottom + 28,
        }}
        showsVerticalScrollIndicator
      >
        {loading ? (
          <View
            style={[
              styles.stateCard,
              { backgroundColor: colors.surface, borderColor: colors.line },
            ]}
          >
            <ActivityIndicator size="small" color={colors.indigo} />
            <Text style={styles.stateTitle}>正在从官网加载《{activeMeta.label}》…</Text>
            <Text style={styles.stateSub}>{activeMeta.url.replace(/^https?:\/\//, '')}</Text>
          </View>
        ) : error || !doc ? (
          <View
            style={[
              styles.stateCard,
              { backgroundColor: colors.surface, borderColor: colors.line },
            ]}
          >
            <AlertTriangle size={24} color={colors.amber} />
            <Text style={styles.stateTitle}>无法加载官网声明</Text>
            <Text style={styles.stateSub}>{error || '请检查网络连接后重试。'}</Text>
            <View style={styles.stateActions}>
              <PressableScale
                onPress={() => void loadDoc(activeDoc, true)}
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
                <Text style={styles.linkBtnText}>浏览器打开</Text>
              </PressableScale>
            </View>
          </View>
        ) : (
          <View
            style={[
              styles.docCard,
              { backgroundColor: colors.surface, borderColor: colors.line },
            ]}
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
          </View>
        )}

        <View style={styles.footerNote}>
          <Check size={13} color={colors.subtle} />
          <Text style={styles.footerNoteText}>
            声明正文在线拉取自 huimaotech.com 并以原生界面渲染；点击右上角可随时拉取官网最新版本。
          </Text>
        </View>
      </ScrollView>
    </View>
  )
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    root: { flex: 1 },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      paddingHorizontal: 10,
      paddingBottom: 10,
      borderBottomWidth: StyleSheet.hairlineWidth,
    },
    backBtn: {
      width: 38,
      height: 38,
      alignItems: 'center',
      justifyContent: 'center',
    },
    headerTitle: { color: colors.text, fontSize: 17, fontWeight: '800' },
    headerSub: { marginTop: 2, color: colors.muted, fontSize: 9.5 },
    tabsWrap: {
      flexDirection: 'row',
      gap: 6,
      paddingHorizontal: 14,
      paddingVertical: 9,
      borderBottomWidth: StyleSheet.hairlineWidth,
    },
    tab: {
      flex: 1,
      height: 34,
      borderRadius: 11,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 4,
      backgroundColor: colors.surfaceAlt,
    },
    tabActive: { backgroundColor: colors.indigo },
    tabText: { color: colors.muted, fontSize: 10.5, fontWeight: '800' },
    tabTextActive: { color: colors.onAccent },
    scroll: { flex: 1 },
    stateCard: {
      paddingHorizontal: 20,
      paddingVertical: 32,
      borderRadius: 18,
      borderWidth: StyleSheet.hairlineWidth,
      alignItems: 'center',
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
    docCard: {
      paddingHorizontal: 15,
      paddingVertical: 15,
      borderRadius: 18,
      borderWidth: StyleSheet.hairlineWidth,
    },
    docTitle: { color: colors.text, fontSize: 16, fontWeight: '800', marginBottom: 4 },
    docMeta: { color: colors.subtle, fontSize: 10.5, marginBottom: 10 },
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
      marginTop: 16,
      marginBottom: 2,
    },
    endLine: { flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: colors.line },
    endText: { color: colors.subtle, fontSize: 9.5, fontWeight: '700' },
    footerNote: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 7,
      marginTop: 12,
      paddingHorizontal: 6,
    },
    footerNoteText: { flex: 1, color: colors.subtle, fontSize: 9.5, lineHeight: 15 },
  })
}

function useStyles() {
  const { colors } = useTheme()
  return useMemo(() => createStyles(colors), [colors])
}
