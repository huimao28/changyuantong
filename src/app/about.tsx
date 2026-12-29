import { useMemo } from 'react'
import { router } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import {
  ArrowLeft,
  ChevronRight,
  Code2,
  ExternalLink,
  FileText,
  Globe,
  Heart,
  HeartHandshake,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
} from 'lucide-react-native'
import { Image, Linking, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { appAlert } from '../components/AppDialog'
import { PressableScale } from '../components/PressableScale'
import {
  APP_NAME,
  OFFICIAL_WEBSITE_URL,
  PROJECT_URL,
  SCHOOL_NAME,
  SPONSOR_URL,
  UPSTREAM_HUGONGTONG_URL,
} from '../config'
import { currentAppVersion, IS_TEST_BUILD } from '../services/update'
import { useTheme } from '../state/ThemeProvider'
import type { ThemeColors } from '../theme'
import { PAPER_BODY_FONT, PAPER_SERIF_FONT } from '../theme/paper'

const APP_ICON = require('../../assets/icon.png') as number

function openExternalUrl(url: string) {
  void Linking.openURL(url).catch(() => {
    appAlert('无法打开链接', '请检查网络或浏览器设置后重试。')
  })
}

function groupItemRadius(index: number, total: number) {
  const outer = 22
  const inner = 6
  if (total <= 1) {
    return { borderRadius: outer }
  }
  if (index === 0) {
    return {
      borderTopLeftRadius: outer,
      borderTopRightRadius: outer,
      borderBottomLeftRadius: inner,
      borderBottomRightRadius: inner,
    }
  }
  if (index === total - 1) {
    return {
      borderTopLeftRadius: inner,
      borderTopRightRadius: inner,
      borderBottomLeftRadius: outer,
      borderBottomRightRadius: outer,
    }
  }
  return { borderRadius: inner }
}

export default function AboutScreen() {
  const { colors, mode } = useTheme()
  const styles = useStyles()
  const insets = useSafeAreaInsets()
  const version = currentAppVersion()

  const projectItems = [
    {
      key: 'website',
      icon: Globe,
      title: '灰猫应用官网',
      summary: 'huimaotech.com',
      color: colors.indigo,
      bg: colors.indigoSoft,
      onPress: () => openExternalUrl(OFFICIAL_WEBSITE_URL),
    },
    {
      key: 'github',
      icon: Code2,
      title: 'GitHub 开源仓库',
      summary: PROJECT_URL.replace(/^https?:\/\//, ''),
      color: colors.green,
      bg: colors.greenSoft,
      onPress: () => openExternalUrl(PROJECT_URL),
    },
  ]

  const legalItems = [
    {
      key: 'privacy',
      icon: ShieldCheck,
      title: '隐私政策',
      summary: '信息收集、本地存储与权限说明',
      color: colors.green,
      bg: colors.greenSoft,
      onPress: () => router.push({ pathname: '/legal', params: { doc: 'privacy' } }),
    },
    {
      key: 'terms',
      icon: FileText,
      title: '用户协议',
      summary: '服务规则与使用约定',
      color: colors.indigo,
      bg: colors.indigoSoft,
      onPress: () => router.push({ pathname: '/legal', params: { doc: 'terms' } }),
    },
    {
      key: 'disclaimer',
      icon: ShieldAlert,
      title: '风险告知与免责声明',
      summary: '第三方校园服务与责任边界',
      color: colors.amber,
      bg: colors.amber + '22',
      onPress: () => router.push({ pathname: '/legal', params: { doc: 'disclaimer' } }),
    },
  ]

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <StatusBar style={mode === 'dark' ? 'light' : 'dark'} />

      <View
        style={[
          styles.header,
          {
            paddingTop: insets.top + 8,
            backgroundColor: colors.background,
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
          accessibilityLabel="返回"
        >
          <ArrowLeft size={20} color={colors.text} />
        </PressableScale>
        <Text style={styles.headerTitle}>关于{APP_NAME}</Text>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(insets.bottom, 16) + 28 },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {/* Material 3 Expressive Hero 卡片（参考灰猫系列关于页） */}
        <View style={styles.heroCard}>
          <View style={styles.heroTop}>
            <View style={styles.iconWrap}>
              <Image source={APP_ICON} style={styles.appIcon} resizeMode="cover" />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.heroTitle}>{APP_NAME}</Text>
              <View style={styles.versionRow}>
                <View style={styles.versionPill}>
                  <Text style={styles.versionText}>
                    v{version.name}（{version.code}）
                  </Text>
                </View>
                {IS_TEST_BUILD ? (
                  <View style={styles.betaPill}>
                    <Text style={styles.betaText}>Beta</Text>
                  </View>
                ) : null}
              </View>
            </View>
          </View>
          <Text style={styles.heroDesc}>
            面向{SCHOOL_NAME}同学打造的非官方校园生活工具，集成课程表、校园卡与宿舍水电、易校园热水、饮水机、咕咚智能门禁及校园服务大厅。坚持本地优先、简洁流畅、开源免费。
          </Text>
        </View>

        {/* 项目与官网 */}
        <Text style={styles.groupTitle}>项目与官网</Text>
        <View style={styles.groupStack}>
          {projectItems.map((item, index) => {
            const Icon = item.icon
            return (
              <PressableScale
                key={item.key}
                onPress={item.onPress}
                style={[styles.tile, groupItemRadius(index, projectItems.length)]}
              >
                <View style={[styles.tileIcon, { backgroundColor: item.bg }]}>
                  <Icon size={18} color={item.color} />
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.tileTitle}>{item.title}</Text>
                  <Text style={styles.tileSummary} numberOfLines={1}>
                    {item.summary}
                  </Text>
                </View>
                <ExternalLink size={16} color={colors.subtle} />
              </PressableScale>
            )
          })}
        </View>

        {/* Sponsor 高亮卡片（同款灰猫系列样式） */}
        <PressableScale
          onPress={() => openExternalUrl(SPONSOR_URL)}
          style={[
            styles.sponsorCard,
            { backgroundColor: mode === 'dark' ? '#593315' : '#FFE0C2' },
          ]}
        >
          <Heart
            size={26}
            color={mode === 'dark' ? '#FFC48A' : '#9A4E00'}
            fill={mode === 'dark' ? '#FFC48A' : '#9A4E00'}
          />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text
              style={[
                styles.sponsorTitle,
                { color: mode === 'dark' ? '#FFC48A' : '#9A4E00' },
              ]}
            >
              Sponsor
            </Text>
            <Text
              style={[
                styles.sponsorSummary,
                { color: mode === 'dark' ? 'rgba(255,196,138,0.86)' : 'rgba(154,78,0,0.85)' },
              ]}
              numberOfLines={1}
            >
              支持持续开发 · huimaotech.com
            </Text>
          </View>
          <ExternalLink size={18} color={mode === 'dark' ? '#FFC48A' : '#9A4E00'} />
        </PressableScale>

        {/* 协议与隐私 */}
        <Text style={styles.groupTitle}>协议与隐私</Text>
        <View style={styles.groupStack}>
          {legalItems.map((item, index) => {
            const Icon = item.icon
            return (
              <PressableScale
                key={item.key}
                onPress={item.onPress}
                style={[styles.tile, groupItemRadius(index, legalItems.length)]}
              >
                <View style={[styles.tileIcon, { backgroundColor: item.bg }]}>
                  <Icon size={18} color={item.color} />
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.tileTitle}>{item.title}</Text>
                  <Text style={styles.tileSummary} numberOfLines={1}>
                    {item.summary}
                  </Text>
                </View>
                <ChevronRight size={17} color={colors.subtle} />
              </PressableScale>
            )
          })}
        </View>

        {/* 开源致谢 */}
        <Text style={styles.groupTitle}>开源致谢</Text>
        <View style={styles.groupStack}>
          <PressableScale
            onPress={() => openExternalUrl(UPSTREAM_HUGONGTONG_URL)}
            style={[styles.ackCard, groupItemRadius(0, 2)]}
          >
            <View style={styles.ackHeader}>
              <View style={[styles.tileIcon, { backgroundColor: colors.indigoSoft }]}>
                <HeartHandshake size={18} color={colors.indigo} />
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.tileTitle}>湖工通（hugongtong）</Text>
                <Text style={styles.tileSummary}>Hiroshi2233/hugongtong · MIT License</Text>
              </View>
              <ExternalLink size={16} color={colors.subtle} />
            </View>
            <Text style={styles.ackBody}>
              致谢湖工通开源项目提供的基础架构与设计参考。{APP_NAME}遵循 MIT 开源协议，在其基础上针对{SCHOOL_NAME}校园系统完成了全面适配与功能扩展。
            </Text>
          </PressableScale>

          <View style={[styles.ackCard, groupItemRadius(1, 2)]}>
            <View style={styles.ackHeader}>
              <View style={[styles.tileIcon, { backgroundColor: colors.skySoft }]}>
                <Sparkles size={18} color={colors.sky} />
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.tileTitle}>开源技术生态</Text>
                <Text style={styles.tileSummary}>React Native · Expo · Lucide Icons</Text>
              </View>
            </View>
            <Text style={styles.ackBody}>
              感谢 React Native、Expo、react-native-ble-plx、Lucide 等开源社区与维护者，以及所有参与测试和反馈的{SCHOOL_NAME}同学。
            </Text>
          </View>
        </View>

        <Text style={styles.footnote}>
          {APP_NAME}为灰猫系列非官方校园应用，与{SCHOOL_NAME}及各第三方服务方无隶属、合作或官方授权关系。
        </Text>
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
      gap: 6,
      paddingHorizontal: 10,
      paddingBottom: 10,
    },
    backBtn: {
      width: 40,
      height: 40,
      borderRadius: 20,
      alignItems: 'center',
      justifyContent: 'center',
    },
    headerTitle: {
      color: colors.text,
      fontSize: 18,
      fontFamily: PAPER_SERIF_FONT,
      fontWeight: '800',
    },
    scroll: { flex: 1 },
    scrollContent: {
      paddingHorizontal: 16,
      paddingTop: 6,
    },
    heroCard: {
      borderRadius: 30,
      padding: 22,
      backgroundColor: colors.indigoSoft,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.indigo + '26',
    },
    heroTop: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 14,
    },
    iconWrap: {
      width: 58,
      height: 58,
      borderRadius: 18,
      overflow: 'hidden',
      backgroundColor: colors.surface,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.line,
    },
    appIcon: {
      width: '100%',
      height: '100%',
    },
    heroTitle: {
      color: colors.text,
      fontSize: 22,
      fontFamily: PAPER_SERIF_FONT,
      fontWeight: '800',
    },
    versionRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      marginTop: 6,
    },
    versionPill: {
      paddingHorizontal: 10,
      paddingVertical: 3.5,
      borderRadius: 999,
      backgroundColor: colors.indigo + '1F',
    },
    versionText: {
      color: colors.indigo,
      fontSize: 11.5,
      fontWeight: '700',
    },
    betaPill: {
      paddingHorizontal: 8,
      paddingVertical: 3.5,
      borderRadius: 999,
      backgroundColor: colors.amber + '2A',
    },
    betaText: {
      color: colors.amber,
      fontSize: 11,
      fontWeight: '800',
    },
    heroDesc: {
      marginTop: 14,
      color: colors.text,
      opacity: 0.86,
      fontSize: 12.5,
      lineHeight: 20,
      fontFamily: PAPER_BODY_FONT,
    },
    groupTitle: {
      marginTop: 20,
      marginBottom: 8,
      marginLeft: 6,
      color: colors.indigo,
      fontSize: 12,
      fontWeight: '800',
      letterSpacing: 0.3,
    },
    groupStack: {
      gap: 3,
    },
    tile: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 13,
      paddingHorizontal: 16,
      paddingVertical: 14,
      backgroundColor: colors.surface,
    },
    tileIcon: {
      width: 38,
      height: 38,
      borderRadius: 13,
      alignItems: 'center',
      justifyContent: 'center',
    },
    tileTitle: {
      color: colors.text,
      fontSize: 14,
      fontWeight: '700',
    },
    tileSummary: {
      marginTop: 2,
      color: colors.muted,
      fontSize: 11.5,
      fontFamily: PAPER_BODY_FONT,
    },
    sponsorCard: {
      marginTop: 12,
      minHeight: 72,
      borderRadius: 24,
      paddingHorizontal: 18,
      paddingVertical: 14,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 14,
    },
    sponsorTitle: {
      fontSize: 15.5,
      fontWeight: '700',
    },
    sponsorSummary: {
      marginTop: 2,
      fontSize: 12,
      fontFamily: PAPER_BODY_FONT,
    },
    ackCard: {
      paddingHorizontal: 16,
      paddingVertical: 14,
      backgroundColor: colors.surface,
    },
    ackHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 13,
    },
    ackBody: {
      marginTop: 10,
      color: colors.muted,
      fontSize: 12,
      lineHeight: 19,
      fontFamily: PAPER_BODY_FONT,
    },
    footnote: {
      marginTop: 18,
      paddingHorizontal: 8,
      color: colors.subtle,
      fontSize: 11,
      lineHeight: 17,
      textAlign: 'center',
      fontFamily: PAPER_BODY_FONT,
    },
  })
}

function useStyles() {
  const { colors } = useTheme()
  return useMemo(() => createStyles(colors), [colors])
}
