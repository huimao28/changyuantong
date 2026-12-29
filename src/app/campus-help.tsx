import { useMemo, useState } from 'react'
import { router } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import {
  ChevronDown,
  ChevronLeft,
  ChevronUp,
  HelpCircle,
  Phone,
} from 'lucide-react-native'
import { ScrollView, StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { GlassSurface } from '../components/PaperUI'
import { PressableScale } from '../components/PressableScale'
import { CAMPUS_HELP_FAQS } from '../services/campusInfo'
import { useTheme } from '../state/ThemeProvider'
import type { ThemeColors } from '../theme'
import { PAPER_BODY_FONT, PAPER_SERIF_FONT } from '../theme/paper'

export default function CampusHelpScreen() {
  const { colors, mode } = useTheme()
  const styles = useStyles()
  const insets = useSafeAreaInsets()
  const [openId, setOpenId] = useState<string | null>(CAMPUS_HELP_FAQS[0]?.id ?? null)

  return (
    <View style={[styles.root, { paddingTop: insets.top + 6 }]}>
      <StatusBar style={mode === 'dark' ? 'light' : 'dark'} />
      <View style={styles.header}>
        <PressableScale onPress={() => router.back()} style={styles.backBtn}>
          <ChevronLeft size={20} color={colors.text} />
        </PressableScale>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>帮助中心</Text>
          <Text style={styles.subtitle}>一卡通、水电、课表与生活常见问题</Text>
        </View>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          styles.scroll,
          { paddingBottom: Math.max(insets.bottom, 16) + 24 },
        ]}
      >
        {CAMPUS_HELP_FAQS.map((item) => {
          const expanded = openId === item.id
          return (
            <PressableScale
              key={item.id}
              onPress={() => setOpenId(expanded ? null : item.id)}
            >
              <GlassSurface style={styles.card} contentStyle={styles.cardInner}>
                <View style={styles.qRow}>
                  <View style={[styles.iconBox, { backgroundColor: colors.indigoSoft }]}>
                    <HelpCircle size={16} color={colors.indigo} />
                  </View>
                  <Text style={styles.qText}>{item.q}</Text>
                  {expanded ? (
                    <ChevronUp size={17} color={colors.subtle} />
                  ) : (
                    <ChevronDown size={17} color={colors.subtle} />
                  )}
                </View>
                {expanded ? <Text style={styles.aText}>{item.a}</Text> : null}
              </GlassSurface>
            </PressableScale>
          )
        })}

        <PressableScale onPress={() => router.push('/campus-phones')}>
          <GlassSurface style={styles.phoneBanner} contentStyle={styles.phoneBannerInner}>
            <Phone size={17} color={colors.indigo} />
            <Text style={styles.phoneBannerText}>
              需要联系学校部门？点击查看「校内电话本」一键拨号
            </Text>
          </GlassSurface>
        </PressableScale>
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
    card: { borderRadius: 22 },
    cardInner: {
      padding: 15,
      gap: 10,
    },
    qRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
    },
    iconBox: {
      width: 32,
      height: 32,
      borderRadius: 11,
      alignItems: 'center',
      justifyContent: 'center',
    },
    qText: {
      flex: 1,
      fontSize: 14.5,
      fontWeight: '700',
      color: c.text,
      lineHeight: 20,
      fontFamily: PAPER_SERIF_FONT,
    },
    aText: {
      paddingLeft: 42,
      fontSize: 13.5,
      lineHeight: 21,
      color: c.muted,
      fontFamily: PAPER_BODY_FONT,
    },
    phoneBanner: { borderRadius: 20, marginTop: 4 },
    phoneBannerInner: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      padding: 14,
    },
    phoneBannerText: {
      flex: 1,
      fontSize: 13,
      fontWeight: '600',
      color: c.indigo,
      fontFamily: PAPER_BODY_FONT,
    },
  })
}

function useStyles() {
  const { colors } = useTheme()
  return useMemo(() => createStyles(colors), [colors])
}
