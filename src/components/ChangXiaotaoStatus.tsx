import { BookOpen, Check, Code2, PenLine, Search, Sparkles } from 'lucide-react-native'
import { useEffect, useMemo, useState } from 'react'
import { Animated, Easing, Image, StyleSheet, Text, View } from 'react-native'
import { useTheme } from '../state/ThemeProvider'

export type XiaotaoActivity = 'preparing' | 'thinking' | 'searching' | 'coding' | 'writing' | 'done'

export const XIAOTAO_ACTIVITY_LABEL: Record<XiaotaoActivity, string> = {
  preparing: '正在整理课表和校园信息…',
  thinking: '正在思考…',
  searching: '正在查资料…',
  coding: '正在写代码…',
  writing: '正在写回复…',
  done: '弄好啦',
}

/** 按指令内容判断常小桃在干什么，决定形象动作。 */
export function classifyXiaotaoActivity(text: string): XiaotaoActivity {
  if (/代码|程序|bug|报错|脚本|函数|接口|api|开发|编程/i.test(text)) return 'coding'
  if (/查|找|搜|资料|余额|课表|天气|电费|校园卡|什么时候|在哪|多少/.test(text)) return 'searching'
  if (/写|整理|总结|计划|作文|文案|翻译|改/.test(text)) return 'writing'
  return 'thinking'
}

const MASCOT = require('../../assets/ai-mascot.jpg')

/**
 * 会动的常小桃状态形象（Muse 式布局）：下指令后大形象出现在顶部居中，
 * 下方状态牌写明在干啥；动作与正在做的事对应——
 * 整理信息翻书、思考冒泡泡、查资料举放大镜左右扫、写代码快速敲击点头、
 * 写回复挥铅笔划动、弄好跳一下。
 */
export function ChangXiaotaoStatus({ activity, top = 96 }: { activity: XiaotaoActivity; top?: number }) {
  const { colors } = useTheme()
  const styles = useMemo(() => createStyles(colors), [colors])

  const [bob] = useState(() => new Animated.Value(0))
  const [sway] = useState(() => new Animated.Value(0))
  const [prop] = useState(() => new Animated.Value(0))
  const [bubble] = useState(() => new Animated.Value(0))
  const [pop] = useState(() => new Animated.Value(0))

  useEffect(() => {
    pop.setValue(0)
    Animated.spring(pop, { toValue: 1, friction: 6, tension: 90, useNativeDriver: true }).start()
  }, [activity, pop])

  useEffect(() => {
    const loops = [
      Animated.loop(Animated.sequence([
        Animated.timing(bob, { toValue: 1, duration: 620, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.timing(bob, { toValue: 0, duration: 620, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      ])),
      Animated.loop(Animated.sequence([
        Animated.timing(sway, { toValue: 1, duration: 900, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.timing(sway, { toValue: -1, duration: 900, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.timing(sway, { toValue: 0, duration: 450, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      ])),
      Animated.loop(Animated.sequence([
        Animated.timing(prop, { toValue: 1, duration: 420, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.timing(prop, { toValue: 0, duration: 420, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      ])),
      Animated.loop(Animated.timing(bubble, { toValue: 1, duration: 1400, easing: Easing.out(Easing.quad), useNativeDriver: true })),
    ]
    loops.forEach((l) => l.start())
    return () => loops.forEach((l) => l.stop())
  }, [bob, bubble, prop, sway])

  // 动作幅度/节奏跟正在做的事对应
  const bobAmp = activity === 'done' ? -14 : activity === 'coding' ? -5 : activity === 'searching' ? -3 : -7
  const swayDeg = activity === 'searching' ? 9 : activity === 'writing' ? 6 : activity === 'coding' ? 3 : 5
  const scanX = activity === 'searching' ? 10 : activity === 'writing' ? 5 : 0

  const Icon = activity === 'searching' ? Search
    : activity === 'coding' ? Code2
    : activity === 'writing' ? PenLine
    : activity === 'preparing' ? BookOpen
    : activity === 'done' ? Check
    : Sparkles

  return (
    <Animated.View
      pointerEvents="none"
      style={[styles.card, { top, opacity: pop, transform: [{ scale: pop.interpolate({ inputRange: [0, 1], outputRange: [0.85, 1] }) }] }]}
      accessibilityLabel={`常小桃${XIAOTAO_ACTIVITY_LABEL[activity]}`}
    >
      <View style={styles.stage}>
        {activity === 'thinking' || activity === 'preparing' ? (
          <>
            {[0, 1, 2].map((i) => (
              <Animated.View
                key={i}
                style={[
                  styles.bubble,
                  {
                    right: 8 + i * 16,
                    width: 9 + i * 5,
                    height: 9 + i * 5,
                    borderRadius: 99,
                    opacity: bubble.interpolate({ inputRange: [0, 0.25, 1], outputRange: [0, 0.9, 0] }),
                    transform: [{ translateY: bubble.interpolate({ inputRange: [0, 1], outputRange: [0, -30 - i * 9] }) }],
                  },
                ]}
              />
            ))}
          </>
        ) : null}
        <Animated.View
          style={{
            transform: [
              { translateY: bob.interpolate({ inputRange: [0, 1], outputRange: [0, bobAmp] }) },
              { translateX: sway.interpolate({ inputRange: [-1, 1], outputRange: [-scanX, scanX] }) },
              { rotate: sway.interpolate({ inputRange: [-1, 1], outputRange: [`-${swayDeg}deg`, `${swayDeg}deg`] }) },
            ],
          }}
        >
          <Image source={MASCOT} style={styles.mascot} resizeMode="cover" />
        </Animated.View>
        <Animated.View
          style={[
            styles.propBadge,
            {
              transform: [
                { translateX: prop.interpolate({ inputRange: [0, 1], outputRange: [0, activity === 'searching' ? 9 : activity === 'writing' ? 7 : activity === 'preparing' ? -6 : 0] }) },
                { translateY: prop.interpolate({ inputRange: [0, 1], outputRange: [0, activity === 'coding' ? 5 : activity === 'searching' ? -5 : activity === 'preparing' ? -4 : -3] }) },
                { rotate: prop.interpolate({ inputRange: [0, 1], outputRange: ['0deg', activity === 'writing' ? '-24deg' : activity === 'preparing' ? '-14deg' : '16deg'] }) },
              ],
            },
          ]}
        >
          <Icon size={19} color={colors.onAccent} />
        </Animated.View>
      </View>
      <View style={styles.textCol}>
        <Text style={styles.name}>常小桃</Text>
        <Text style={styles.label}>{XIAOTAO_ACTIVITY_LABEL[activity]}</Text>
      </View>
    </Animated.View>
  )
}

function createStyles(colors: ReturnType<typeof useTheme>['colors']) {
  return StyleSheet.create({
    card: {
      position: 'absolute',
      left: 0,
      right: 0,
      zIndex: 20,
      alignItems: 'center',
    },
    stage: { width: 148, height: 148, alignItems: 'center', justifyContent: 'center' },
    mascot: {
      width: 132,
      height: 132,
      borderRadius: 66,
      backgroundColor: '#FAF4EC',
      borderWidth: 3,
      borderColor: colors.indigoSoft,
      boxShadow: '0px 12px 30px rgba(0,0,0,0.18)',
    },
    bubble: { position: 'absolute', top: 6, backgroundColor: colors.indigo },
    propBadge: {
      position: 'absolute',
      right: 0,
      bottom: 4,
      width: 38,
      height: 38,
      borderRadius: 19,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.indigo,
      borderWidth: 3,
      borderColor: colors.surface,
      boxShadow: '0px 6px 16px rgba(0,0,0,0.18)',
    },
    textCol: {
      marginTop: -16,
      alignItems: 'center',
      gap: 1,
      paddingHorizontal: 24,
      paddingVertical: 8,
      borderRadius: 24,
      backgroundColor: colors.surface,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.line,
      boxShadow: '0px 8px 24px rgba(0,0,0,0.14)',
    },
    name: { color: colors.text, fontSize: 15, fontWeight: '800', textAlign: 'center' },
    label: { color: colors.muted, fontSize: 12.5, fontWeight: '600', textAlign: 'center' },
  })
}
