import AsyncStorage from '@react-native-async-storage/async-storage'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { router, useLocalSearchParams } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Newspaper,
  RefreshCw,
  Star,
} from 'lucide-react-native'
import {
  ActivityIndicator,
  Image,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { GlassSurface } from '../components/PaperUI'
import { PressableScale } from '../components/PressableScale'
import { showToast } from '../components/Toast'
import { Sheet } from '../components/ui'
import {
  CAMPUS_NEWS_CHANNELS,
  fetchCampusArticle,
  fetchChannelNews,
  type CampusArticleDetail,
  type CampusNewsItem,
} from '../services/campusInfo'
import { useTheme } from '../state/ThemeProvider'
import type { ThemeColors } from '../theme'
import { PAPER_BODY_FONT, PAPER_SERIF_FONT } from '../theme/paper'
import { friendlyError } from '../utils/errors'

const PINNED_CHANNEL_KEY = 'cyt.news.pinnedChannel.v1'

export default function CampusNewsScreen() {
  const { colors, mode } = useTheme()
  const styles = useStyles()
  const insets = useSafeAreaInsets()
  const params = useLocalSearchParams<{ channel?: string }>()
  const paramChannel =
    params.channel && CAMPUS_NEWS_CHANNELS.some((c) => c.id === params.channel)
      ? params.channel
      : null

  const [channelId, setChannelId] = useState<string>(paramChannel ?? 'xxyw')
  const [pinnedId, setPinnedId] = useState<string | null>(null)
  const [items, setItems] = useState<CampusNewsItem[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [readerOpen, setReaderOpen] = useState(false)
  const [activeItem, setActiveItem] = useState<CampusNewsItem | null>(null)
  const [articleLoading, setArticleLoading] = useState(false)
  const [article, setArticle] = useState<CampusArticleDetail | null>(null)
  const [articleError, setArticleError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    void AsyncStorage.getItem(PINNED_CHANNEL_KEY).then((saved) => {
      if (cancelled || !saved) return
      if (!CAMPUS_NEWS_CHANNELS.some((c) => c.id === saved)) return
      setPinnedId(saved)
      if (!paramChannel) setChannelId(saved)
    })
    return () => {
      cancelled = true
    }
  }, [paramChannel])

  useEffect(() => {
    if (!paramChannel) return undefined
    const timer = setTimeout(() => setChannelId(paramChannel), 0)
    return () => clearTimeout(timer)
  }, [paramChannel])

  const activeChannel = useMemo(
    () => CAMPUS_NEWS_CHANNELS.find((c) => c.id === channelId) ?? CAMPUS_NEWS_CHANNELS[0],
    [channelId],
  )

  const orderedChannels = useMemo(() => {
    if (!pinnedId) return CAMPUS_NEWS_CHANNELS
    const pinned = CAMPUS_NEWS_CHANNELS.find((c) => c.id === pinnedId)
    if (!pinned) return CAMPUS_NEWS_CHANNELS
    return [pinned, ...CAMPUS_NEWS_CHANNELS.filter((c) => c.id !== pinnedId)]
  }, [pinnedId])

  const loadNews = useCallback(
    async (targetChannel: string, isPull = false) => {
      if (isPull) setRefreshing(true)
      else setLoading(true)
      setError(null)
      try {
        const list = await fetchChannelNews(targetChannel)
        setItems(list)
      } catch (e) {
        setError(friendlyError(e, '加载常德学院资讯失败，请稍后重试'))
      } finally {
        setLoading(false)
        setRefreshing(false)
      }
    },
    [],
  )

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadNews(channelId, false)
    }, 0)
    return () => clearTimeout(timer)
  }, [channelId, loadNews])

  const togglePinChannel = async () => {
    if (pinnedId === channelId) {
      setPinnedId(null)
      await AsyncStorage.removeItem(PINNED_CHANNEL_KEY).catch(() => undefined)
      showToast('已取消默认置顶频道')
    } else {
      setPinnedId(channelId)
      await AsyncStorage.setItem(PINNED_CHANNEL_KEY, channelId).catch(() => undefined)
      showToast(`已将「${activeChannel.name}」设为默认频道`)
    }
  }

  const openArticle = async (item: CampusNewsItem) => {
    setActiveItem(item)
    setReaderOpen(true)
    setArticle(null)
    setArticleError(null)
    setArticleLoading(true)
    try {
      const detail = await fetchCampusArticle(item)
      setArticle(detail)
    } catch (e) {
      setArticleError(friendlyError(e, '正文解析失败，可点击下方按钮在原网页中阅读'))
    } finally {
      setArticleLoading(false)
    }
  }

  const isPinned = pinnedId === channelId

  return (
    <View style={[styles.root, { paddingTop: insets.top + 6 }]}>
      <StatusBar style={mode === 'dark' ? 'light' : 'dark'} />
      <View style={styles.header}>
        <PressableScale onPress={() => router.back()} style={styles.backBtn}>
          <ChevronLeft size={20} color={colors.text} />
        </PressableScale>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>{activeChannel.name}</Text>
          <Text style={styles.subtitle}>常德学院校园与学院动态 · 原生阅读</Text>
        </View>
        <PressableScale
          onPress={() => void togglePinChannel()}
          style={[
            styles.backBtn,
            isPinned && { backgroundColor: colors.indigoSoft, borderColor: colors.indigo },
          ]}
          accessibilityLabel="设为默认频道"
        >
          <Star
            size={17}
            color={colors.indigo}
            fill={isPinned ? colors.indigo : 'transparent'}
          />
        </PressableScale>
        <PressableScale
          onPress={() => void loadNews(channelId, true)}
          style={styles.backBtn}
        >
          {refreshing ? (
            <ActivityIndicator size="small" color={colors.indigo} />
          ) : (
            <RefreshCw size={17} color={colors.indigo} />
          )}
        </PressableScale>
      </View>

      <View style={styles.channelBarWrap}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.channelBar}
        >
          {orderedChannels.map((ch) => {
            const selected = ch.id === channelId
            return (
              <PressableScale
                key={ch.id}
                onPress={() => setChannelId(ch.id)}
                style={[
                  styles.channelChip,
                  selected && { backgroundColor: colors.indigo, borderColor: colors.indigo },
                ]}
              >
                <Text
                  style={[
                    styles.channelChipText,
                    selected && { color: colors.onAccent },
                  ]}
                >
                  {ch.id === pinnedId ? '★ ' : ''}
                  {ch.name}
                </Text>
              </PressableScale>
            )
          })}
        </ScrollView>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void loadNews(channelId, true)}
            tintColor={colors.indigo}
          />
        }
        contentContainerStyle={[
          styles.scroll,
          { paddingBottom: Math.max(insets.bottom, 16) + 24 },
        ]}
      >
        {loading ? (
          <View style={styles.centerBox}>
            <ActivityIndicator size="large" color={colors.indigo} />
            <Text style={styles.mutedText}>正在同步「{activeChannel.name}」…</Text>
          </View>
        ) : error ? (
          <View style={styles.centerBox}>
            <Text style={styles.errorText}>{error}</Text>
            <PressableScale
              onPress={() => void loadNews(channelId, false)}
              style={styles.retryBtn}
            >
              <Text style={styles.retryBtnText}>重新加载</Text>
            </PressableScale>
          </View>
        ) : items.length === 0 ? (
          <View style={styles.centerBox}>
            <Newspaper size={28} color={colors.subtle} />
            <Text style={styles.mutedText}>暂无可显示的动态条目</Text>
            <PressableScale
              onPress={() =>
                router.push({
                  pathname: '/webview',
                  params: { url: activeChannel.url, title: activeChannel.name },
                })
              }
              style={styles.originLinkBtn}
            >
              <ExternalLink size={14} color={colors.indigo} />
              <Text style={styles.originLinkText}>在应用内网页查看</Text>
            </PressableScale>
          </View>
        ) : (
          items.map((item) => (
            <PressableScale key={item.id} onPress={() => void openArticle(item)}>
              <GlassSurface style={styles.newsCard} contentStyle={styles.newsInner}>
                <View style={{ flex: 1 }}>
                  <View style={styles.metaRow}>
                    <Calendar size={12} color={colors.indigo} />
                    <Text style={styles.dateText}>{item.date}</Text>
                    <View style={styles.sourcePill}>
                      <Text style={styles.sourcePillText}>
                        {item.source === 'wechat' ? '官微' : activeChannel.name}
                      </Text>
                    </View>
                  </View>
                  <Text style={styles.newsTitle}>{item.title}</Text>
                </View>
                <ChevronRight size={17} color={colors.subtle} />
              </GlassSurface>
            </PressableScale>
          ))
        )}
      </ScrollView>

      <Sheet
        visible={readerOpen}
        onClose={() => setReaderOpen(false)}
        title={article?.author || activeChannel.name}
      >
        {articleLoading ? (
          <View style={styles.centerBox}>
            <ActivityIndicator size="small" color={colors.indigo} />
            <Text style={styles.mutedText}>正在排版正文内容…</Text>
          </View>
        ) : articleError ? (
          <View style={styles.centerBox}>
            <Text style={styles.errorText}>{articleError}</Text>
            {activeItem?.url ? (
              <PressableScale
                onPress={() => {
                  setReaderOpen(false)
                  router.push({
                    pathname: '/webview',
                    params: { url: activeItem.url, title: activeItem.title },
                  })
                }}
                style={styles.retryBtn}
              >
                <ExternalLink size={14} color={colors.onAccent} />
                <Text style={styles.retryBtnText}>在应用内网页查看</Text>
              </PressableScale>
            ) : null}
          </View>
        ) : article ? (
          <ScrollView style={{ maxHeight: 480 }} showsVerticalScrollIndicator={false}>
            <Text style={styles.artTitle}>{article.title}</Text>
            <Text style={styles.artMeta}>
              {article.date || '近期'} · {article.author || activeChannel.name}
            </Text>
            <View style={styles.artBody}>
              {article.blocks.map((block, idx) =>
                block.type === 'text' ? (
                  <Text key={idx} style={styles.artParagraph}>
                    {block.text}
                  </Text>
                ) : (
                  <Image
                    key={idx}
                    source={{ uri: block.uri }}
                    style={styles.artImage}
                    resizeMode="cover"
                  />
                ),
              )}
            </View>
            {activeItem?.url ? (
              <PressableScale
                onPress={() => {
                  setReaderOpen(false)
                  router.push({
                    pathname: '/webview',
                    params: { url: activeItem.url, title: activeItem.title },
                  })
                }}
                style={styles.originLinkBtn}
              >
                <ExternalLink size={14} color={colors.indigo} />
                <Text style={styles.originLinkText}>查看原文排版</Text>
              </PressableScale>
            ) : null}
          </ScrollView>
        ) : null}
      </Sheet>
    </View>
  )
}

function createStyles(c: ThemeColors) {
  return StyleSheet.create({
    root: { flex: 1 },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      paddingHorizontal: 16,
      paddingBottom: 8,
    },
    backBtn: {
      width: 40,
      height: 40,
      borderRadius: 20,
      backgroundColor: c.surface,
      borderWidth: 1,
      borderColor: c.line,
      alignItems: 'center',
      justifyContent: 'center',
    },
    title: {
      fontSize: 18,
      fontWeight: '700',
      color: c.text,
      fontFamily: PAPER_SERIF_FONT,
    },
    subtitle: {
      marginTop: 2,
      fontSize: 12,
      color: c.subtle,
      fontFamily: PAPER_BODY_FONT,
    },
    channelBarWrap: {
      paddingBottom: 10,
    },
    channelBar: {
      paddingHorizontal: 16,
      gap: 8,
    },
    channelChip: {
      paddingHorizontal: 14,
      paddingVertical: 7,
      borderRadius: 999,
      backgroundColor: c.surface,
      borderWidth: 1,
      borderColor: c.line,
    },
    channelChipText: {
      fontSize: 12.5,
      fontWeight: '600',
      color: c.muted,
      fontFamily: PAPER_BODY_FONT,
    },
    scroll: {
      paddingHorizontal: 16,
      gap: 10,
    },
    newsCard: { borderRadius: 22 },
    newsInner: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      padding: 15,
    },
    metaRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      marginBottom: 6,
    },
    dateText: {
      fontSize: 11.5,
      fontWeight: '600',
      color: c.indigo,
      fontVariant: ['tabular-nums'],
    },
    sourcePill: {
      paddingHorizontal: 7,
      paddingVertical: 1.5,
      borderRadius: 999,
      backgroundColor: c.indigoSoft,
    },
    sourcePillText: {
      fontSize: 10,
      fontWeight: '700',
      color: c.indigo,
    },
    newsTitle: {
      fontSize: 14.5,
      lineHeight: 21,
      fontWeight: '700',
      color: c.text,
      fontFamily: PAPER_SERIF_FONT,
    },
    centerBox: {
      alignItems: 'center',
      justifyContent: 'center',
      gap: 12,
      paddingVertical: 48,
    },
    mutedText: {
      fontSize: 13,
      color: c.subtle,
      fontFamily: PAPER_BODY_FONT,
    },
    errorText: {
      fontSize: 13,
      color: c.red,
      textAlign: 'center',
      lineHeight: 20,
    },
    retryBtn: {
      height: 40,
      paddingHorizontal: 18,
      borderRadius: 999,
      backgroundColor: c.indigo,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    retryBtnText: {
      fontSize: 13,
      fontWeight: '700',
      color: c.onAccent,
    },
    artTitle: {
      fontSize: 17,
      lineHeight: 24,
      fontWeight: '700',
      color: c.text,
      fontFamily: PAPER_SERIF_FONT,
    },
    artMeta: {
      marginTop: 6,
      marginBottom: 14,
      fontSize: 12,
      color: c.subtle,
      fontFamily: PAPER_BODY_FONT,
    },
    artBody: {
      gap: 12,
    },
    artParagraph: {
      fontSize: 14.5,
      lineHeight: 23,
      color: c.muted,
      fontFamily: PAPER_BODY_FONT,
    },
    artImage: {
      width: '100%',
      height: 200,
      borderRadius: 16,
      backgroundColor: c.surfaceAlt,
    },
    originLinkBtn: {
      marginTop: 18,
      marginBottom: 10,
      height: 42,
      paddingHorizontal: 18,
      borderRadius: 999,
      backgroundColor: c.indigoSoft,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
    },
    originLinkText: {
      fontSize: 13,
      fontWeight: '700',
      color: c.indigo,
    },
  })
}

function useStyles() {
  const { colors } = useTheme()
  return useMemo(() => createStyles(colors), [colors])
}
