import { useCallback, useEffect, useMemo, useState } from 'react'
import * as Clipboard from 'expo-clipboard'
import { router } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import {
  ChevronLeft,
  Copy,
  MapPin,
  Phone,
  PhoneCall,
  RefreshCw,
  Search,
} from 'lucide-react-native'
import {
  ActivityIndicator,
  Linking,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { GlassSurface } from '../components/PaperUI'
import { PressableScale } from '../components/PressableScale'
import { showToast } from '../components/Toast'
import {
  CAMPUS_ADDRESS,
  DEFAULT_CAMPUS_PHONES,
  fetchCampusPhones,
  type CampusPhoneItem,
} from '../services/campusInfo'
import { useTheme } from '../state/ThemeProvider'
import type { ThemeColors } from '../theme'
import { PAPER_BODY_FONT, PAPER_SERIF_FONT } from '../theme/paper'

type CategoryFilter = '全部' | CampusPhoneItem['category']

const CATEGORIES: CategoryFilter[] = ['全部', '行政办公', '招生咨询', '紧急与后勤']

export default function CampusPhonesScreen() {
  const { colors, mode } = useTheme()
  const styles = useStyles()
  const insets = useSafeAreaInsets()
  const [phones, setPhones] = useState<CampusPhoneItem[]>(DEFAULT_CAMPUS_PHONES)
  const [loading, setLoading] = useState(false)
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState<CategoryFilter>('全部')

  const refresh = useCallback(async () => {
    setLoading(true)
    try {
      const list = await fetchCampusPhones()
      setPhones(list)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    const timer = setTimeout(() => {
      void refresh()
    }, 0)
    return () => clearTimeout(timer)
  }, [refresh])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return phones.filter((item) => {
      if (category !== '全部' && item.category !== category) return false
      if (!q) return true
      return (
        item.name.toLowerCase().includes(q) ||
        item.phone.toLowerCase().includes(q) ||
        (item.note || '').toLowerCase().includes(q)
      )
    })
  }, [category, phones, query])

  const dial = (phone: string) => {
    const clean = phone.replace(/[^0-9+*#-]/g, '')
    void Linking.openURL(`tel:${clean}`).catch(() => {
      showToast('无法调起系统拨号界面')
    })
  }

  const copyPhone = async (label: string, phone: string) => {
    await Clipboard.setStringAsync(phone)
    showToast(`已复制 ${label}：${phone}`)
  }

  return (
    <View style={[styles.root, { paddingTop: insets.top + 6 }]}>
      <StatusBar style={mode === 'dark' ? 'light' : 'dark'} />
      <View style={styles.header}>
        <PressableScale onPress={() => router.back()} style={styles.backBtn}>
          <ChevronLeft size={20} color={colors.text} />
        </PressableScale>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>校内电话本</Text>
          <Text style={styles.subtitle}>常德学院常用服务电话 · 一键拨号</Text>
        </View>
        <PressableScale onPress={() => void refresh()} style={styles.backBtn}>
          {loading ? (
            <ActivityIndicator size="small" color={colors.indigo} />
          ) : (
            <RefreshCw size={17} color={colors.indigo} />
          )}
        </PressableScale>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          styles.scroll,
          { paddingBottom: Math.max(insets.bottom, 16) + 24 },
        ]}
      >
        <GlassSurface style={styles.searchCard} contentStyle={styles.searchInner}>
          <Search size={16} color={colors.subtle} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="搜索部门或号码…"
            placeholderTextColor={colors.subtle}
            style={styles.searchInput}
          />
        </GlassSurface>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipRow}
        >
          {CATEGORIES.map((cat) => {
            const active = category === cat
            return (
              <PressableScale
                key={cat}
                onPress={() => setCategory(cat)}
                style={[styles.chip, active && { backgroundColor: colors.indigo }]}
              >
                <Text style={[styles.chipText, active && { color: colors.onAccent }]}>
                  {cat}
                </Text>
              </PressableScale>
            )
          })}
        </ScrollView>

        <GlassSurface style={styles.addressCard} contentStyle={styles.addressInner}>
          <View style={[styles.iconBox, { backgroundColor: colors.indigoSoft }]}>
            <MapPin size={18} color={colors.indigo} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.addrLabel}>学校地址</Text>
            <Text style={styles.addrText}>{CAMPUS_ADDRESS}</Text>
          </View>
          <PressableScale
            onPress={() => void copyPhone('学校地址', CAMPUS_ADDRESS)}
            style={styles.copyMiniBtn}
          >
            <Copy size={14} color={colors.indigo} />
          </PressableScale>
        </GlassSurface>

        {filtered.length === 0 ? (
          <View style={styles.emptyBox}>
            <Phone size={28} color={colors.subtle} />
            <Text style={styles.emptyText}>未找到匹配的校内电话</Text>
          </View>
        ) : (
          filtered.map((item) => (
            <GlassSurface
              key={item.id}
              style={styles.phoneCard}
              contentStyle={styles.phoneInner}
            >
              <View style={{ flex: 1 }}>
                <View style={styles.nameRow}>
                  <Text style={styles.phoneName}>{item.name}</Text>
                  <View style={styles.catBadge}>
                    <Text style={styles.catBadgeText}>{item.category}</Text>
                  </View>
                </View>
                <Text style={styles.phoneNum}>{item.phone}</Text>
                {item.note ? <Text style={styles.phoneNote}>{item.note}</Text> : null}
              </View>
              <View style={styles.actionCol}>
                <PressableScale
                  onPress={() => dial(item.phone)}
                  style={styles.dialBtn}
                  accessibilityLabel={`拨打 ${item.name}`}
                >
                  <PhoneCall size={15} color={colors.onAccent} />
                  <Text style={styles.dialBtnText}>拨号</Text>
                </PressableScale>
                <PressableScale
                  onPress={() => void copyPhone(item.name, item.phone)}
                  style={styles.copyMiniBtn}
                  accessibilityLabel={`复制 ${item.name}`}
                >
                  <Copy size={14} color={colors.indigo} />
                </PressableScale>
              </View>
            </GlassSurface>
          ))
        )}
      </ScrollView>
    </View>
  )
}

function createStyles(c: ThemeColors) {
  return StyleSheet.create({
    root: { flex: 1 },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      paddingHorizontal: 16,
      paddingBottom: 10,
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
    scroll: {
      paddingHorizontal: 16,
      gap: 10,
    },
    searchCard: { borderRadius: 20 },
    searchInner: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      paddingHorizontal: 14,
      height: 44,
    },
    searchInput: {
      flex: 1,
      fontSize: 14,
      color: c.text,
      fontFamily: PAPER_BODY_FONT,
    },
    chipRow: { gap: 8, paddingVertical: 2 },
    chip: {
      paddingHorizontal: 14,
      paddingVertical: 7,
      borderRadius: 999,
      backgroundColor: c.surface,
      borderWidth: 1,
      borderColor: c.line,
    },
    chipText: {
      fontSize: 12.5,
      fontWeight: '600',
      color: c.muted,
      fontFamily: PAPER_BODY_FONT,
    },
    addressCard: { borderRadius: 20 },
    addressInner: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      padding: 14,
    },
    iconBox: {
      width: 38,
      height: 38,
      borderRadius: 13,
      alignItems: 'center',
      justifyContent: 'center',
    },
    addrLabel: {
      fontSize: 11.5,
      color: c.subtle,
      fontFamily: PAPER_BODY_FONT,
    },
    addrText: {
      marginTop: 2,
      fontSize: 13.5,
      fontWeight: '600',
      color: c.text,
      fontFamily: PAPER_BODY_FONT,
    },
    phoneCard: { borderRadius: 22 },
    phoneInner: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      padding: 14,
    },
    nameRow: {
      flexDirection: 'row',
      alignItems: 'center',
      flexWrap: 'wrap',
      gap: 6,
    },
    phoneName: {
      fontSize: 14.5,
      fontWeight: '700',
      color: c.text,
      fontFamily: PAPER_SERIF_FONT,
    },
    catBadge: {
      paddingHorizontal: 8,
      paddingVertical: 2,
      borderRadius: 999,
      backgroundColor: c.indigoSoft,
    },
    catBadgeText: {
      fontSize: 10.5,
      fontWeight: '600',
      color: c.indigo,
    },
    phoneNum: {
      marginTop: 5,
      fontSize: 16,
      fontWeight: '700',
      color: c.indigo,
      fontVariant: ['tabular-nums'],
    },
    phoneNote: {
      marginTop: 3,
      fontSize: 12,
      color: c.subtle,
      fontFamily: PAPER_BODY_FONT,
    },
    actionCol: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    dialBtn: {
      height: 36,
      paddingHorizontal: 13,
      borderRadius: 999,
      backgroundColor: c.indigo,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
    },
    dialBtnText: {
      fontSize: 12.5,
      fontWeight: '700',
      color: c.onAccent,
    },
    copyMiniBtn: {
      width: 36,
      height: 36,
      borderRadius: 18,
      backgroundColor: c.indigoSoft,
      alignItems: 'center',
      justifyContent: 'center',
    },
    emptyBox: {
      alignItems: 'center',
      justifyContent: 'center',
      gap: 10,
      paddingVertical: 48,
    },
    emptyText: {
      fontSize: 13.5,
      color: c.subtle,
    },
  })
}

function useStyles() {
  const { colors } = useTheme()
  return useMemo(() => createStyles(colors), [colors])
}
