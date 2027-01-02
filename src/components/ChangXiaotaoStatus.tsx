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

const MASCOT = require('../../assets/ai-mascot-avatar.jpg')

/**
 * 会动的常小桃状态形象：下指令后浮在输入框上方，
 * 本体上下浮动+左右摇摆，道具按状态动——
 * 思考冒泡泡、查资料放大镜扫动、写代码敲击、写回复铅笔划动。
 */
export function ChangXiaotaoStatus({ activity }: { activity: XiaotaoActivity }) {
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

  const Icon = activity === 'searching' ? Search
    : activity === 'coding' ? Code2
    : activity === 'writing' ? PenLine
    : activity === 'preparing' ? BookOpen
    : activity === 'done' ? Check
    : Sparkles

  return (
    <Animated.View
      pointerEvents="none"
      style={[styles.card, { opacity: pop, transform: [{ scale: pop.interpolate({ inputRange: [0, 1], outputRange: [0.85, 1] }) }] }]}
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
                    right: 2 + i * 9,
                    width: 5 + i * 3,
                    height: 5 + i * 3,
                    borderRadius: 99,
                    opacity: bubble.interpolate({ inputRange: [0, 0.25, 1], outputRange: [0, 0.9, 0] }),
                    transform: [{ translateY: bubble.interpolate({ inputRange: [0, 1], outputRange: [0, -16 - i * 5] }) }],
                  },
                ]}
              />
            ))}
          </>
        ) : null}
        <Animated.View
          style={{
            transform: [
              { translateY: bob.interpolate({ inputRange: [0, 1], outputRange: [0, activity === 'done' ? -7 : -3.5] }) },
              { rotate: sway.interpolate({ inputRange: [-1, 1], outputRange: ['-4deg', '4deg'] }) },
            ],
          }}
        >
          <Image source={MASCOT} style={styles.mascot} />
        </Animated.View>
        <Animated.View
          style={[
            styles.propBadge,
            {
              transform: [
                { translateX: prop.interpolate({ inputRange: [0, 1], outputRange: [0, activity === 'searching' ? 5 : activity === 'writing' ? 4 : 0] }) },
                { translateY: prop.interpolate({ inputRange: [0, 1], outputRange: [0, activity === 'coding' ? 3 : activity === 'searching' ? -3 : -2] }) },
                { rotate: prop.interpolate({ inputRange: [0, 1], outputRange: ['0deg', activity === 'writing' ? '-18deg' : '12deg'] }) },
              ],
            },
          ]}
        >
          <Icon size={13} color={colors.onAccent} />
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
      alignSelf: 'center',
      bottom: 92,
      zIndex: 20,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      paddingLeft: 8,
      paddingRight: 16,
      paddingVertical: 7,
      borderRadius: 999,
      backgroundColor: colors.surface,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.line,
      boxShadow: '0px 8px 24px rgba(0,0,0,0.16)',
    },
    stage: { width: 46, height: 46, alignItems: 'center', justifyContent: 'center' },
    mascot: { width: 42, height: 42, borderRadius: 21, backgroundColor: '#FAF4EC' },
    bubble: { position: 'absolute', top: 2, backgroundColor: colors.indigo },
    propBadge: {
      position: 'absolute',
      right: -2,
      bottom: -1,
      width: 22,
      height: 22,
      borderRadius: 11,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.indigo,
      borderWidth: 2,
      borderColor: colors.surface,
    },
    textCol: { gap: 1 },
    name: { color: colors.text, fontSize: 12.5, fontWeight: '800' },
    label: { color: colors.muted, fontSize: 11.5, fontWeight: '600' },
  })
}
