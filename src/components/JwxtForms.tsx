import { useMemo, useState } from 'react'
import { PressableScale } from './PressableScale'
import { router } from 'expo-router'
import { Compass, ShieldCheck } from 'lucide-react-native'
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native'
import { useApp } from '../state/AppProvider'
import { useTheme } from '../state/ThemeProvider'
import { useUtility } from '../state/UtilityProvider'
import { EHALL_HOME_URL } from '../services/hbeu'
import { normalizeJwxtUrl } from '../services/jwxt'
import type { ThemeColors } from '../theme'

export function HbeuEhallForm() {
  const {
    courses,
    jwxtUrl,
    setJwxtUrl,
    lastSyncAt,
    ehallSyncing,
    ehallSyncError,
    syncEhallTimetable,
  } = useApp()
  const { ehallLogged } = useUtility()
  const { colors } = useTheme()
  const styles = useStyles()
  const [urlInput, setUrlInput] = useState(
    /\/jwglxt(?:\/|$)/i.test(jwxtUrl || '') ? jwxtUrl : '',
  )
  const [urlHint, setUrlHint] = useState<string | null>(null)

  const hasSavedJwxt = /\/jwglxt(?:\/|$)/i.test(jwxtUrl || '')

  const syncText = lastSyncAt
    ? `上次同步：${new Date(lastSyncAt).getMonth() + 1}月${new Date(
        lastSyncAt,
      ).getDate()}日 ${String(new Date(lastSyncAt).getHours()).padStart(
        2,
        '0',
      )}:${String(new Date(lastSyncAt).getMinutes()).padStart(2, '0')} · ${courses.length} 门课程`
    : '尚未同步课表'

  const saveCustomUrl = () => {
    const trimmed = urlInput.trim()
    if (!trimmed) {
      setJwxtUrl(EHALL_HOME_URL)
      setUrlHint('已清除自定义教务地址。')
      return
    }
    const normalized = normalizeJwxtUrl(trimmed)
    if (!normalized) {
      setUrlHint('请输入有效的 http:// 或 https:// 正方教务地址。')
      return
    }
    setJwxtUrl(normalized)
    setUrlHint('已保存校内正方教务地址。连接校园网后即可直接同步。')
  }

  const openPortalExtractor = () => {
    const target = hasSavedJwxt ? jwxtUrl : EHALL_HOME_URL
    router.push({
      pathname: '/webview',
      params: {
        url: target,
        title: '融合门户 · 提取课表',
        extractTimetable: '1',
      },
    })
  }

  return (
    <View>
      <View style={styles.ehallStatusRow}>
        <View
          style={[
            styles.ehallDot,
            { backgroundColor: ehallLogged ? colors.green : colors.amber },
          ]}
        />
        <Text style={styles.ehallStatusTitle}>
          {ehallLogged ? '融合门户已登录' : '尚未登录融合门户'}
        </Text>
      </View>
      <Text style={styles.ehallStatusText}>
        {ehallLogged
          ? '常德学院正方教务系统仅支持校园网内访问。连接校园网后，点击下方“打开融合门户并提取课表”，进入正方教务首页即自动识别地址并同步整学期课表。'
          : '首次使用请先登录常德学院融合门户（正方统一身份认证 / 正方云扫码）。连上校园网后，进入教务系统即可一键抓取课表。'}
      </Text>
      <Text style={styles.ehallSyncText}>{syncText}</Text>

      {!ehallLogged ? (
        <PressableScale
          onPress={() => router.push('/hbeu-login')}
          style={({ pressed }) => [styles.primaryButton, pressed && { opacity: 0.86 }]}
        >
          <Text style={styles.primaryText}>登录常德学院融合门户</Text>
        </PressableScale>
      ) : (
        <>
          <PressableScale
            onPress={openPortalExtractor}
            style={({ pressed }) => [styles.primaryButton, pressed && { opacity: 0.86 }]}
          >
            <Compass size={16} color={colors.onAccent} />
            <Text style={styles.primaryText}>打开融合门户 / 教务并提取课表</Text>
          </PressableScale>

          {hasSavedJwxt ? (
            <PressableScale
              onPress={syncEhallTimetable}
              disabled={ehallSyncing}
              style={({ pressed }) => [
                styles.secondaryButton,
                ehallSyncing && styles.primaryButtonDisabled,
                pressed && { opacity: 0.86 },
              ]}
            >
              {ehallSyncing ? (
                <ActivityIndicator size="small" color={colors.indigo} />
              ) : null}
              <Text style={styles.secondaryText}>
                {ehallSyncing ? '正在后台同步正方课表…' : '用已保存教务地址一键同步'}
              </Text>
            </PressableScale>
          ) : null}

          <PressableScale
            onPress={() => router.push('/hbeu-login')}
            style={({ pressed }) => [
              styles.secondaryButton,
              pressed && { opacity: 0.86 },
            ]}
          >
            <Text style={styles.secondaryText}>重新登录融合门户</Text>
          </PressableScale>
        </>
      )}

      <View style={styles.urlBox}>
        <Text style={styles.urlLabel}>校内正方教务地址（可选，自动识别后也会保存）</Text>
        <View style={styles.urlRow}>
          <TextInput
            value={urlInput}
            onChangeText={(text) => {
              setUrlInput(text)
              setUrlHint(null)
            }}
            placeholder="例如 http://.../jwglxt/xtgl/login_slogin.html"
            placeholderTextColor={colors.subtle}
            autoCapitalize="none"
            autoCorrect={false}
            style={styles.urlInput}
          />
          <PressableScale onPress={saveCustomUrl} style={styles.urlSaveBtn}>
            <Text style={styles.urlSaveText}>保存</Text>
          </PressableScale>
        </View>
        {urlHint ? <Text style={styles.urlHint}>{urlHint}</Text> : null}
      </View>

      {ehallSyncError ? (
        <View style={styles.errorBox}>
          <Text style={styles.errorText}>{ehallSyncError}</Text>
        </View>
      ) : null}

      <View style={styles.privacyRow}>
        <ShieldCheck size={12} color={colors.subtle} />
        <Text style={styles.privacyText}>
          所有登录均在学校官方融合门户与正方教务网页内完成，登录态与课表数据仅保存在本机。
        </Text>
      </View>
    </View>
  )
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    errorBox: {
      marginTop: 13,
      padding: 11,
      borderRadius: 12,
      backgroundColor: colors.redSoft,
    },
    errorText: {
      color: colors.red,
      fontSize: 10.5,
      fontFamily: 'sans-serif',
      lineHeight: 16,
    },
    primaryButton: {
      marginTop: 16,
      height: 48,
      borderRadius: 15,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      backgroundColor: colors.indigo,
    },
    primaryButtonDisabled: {
      opacity: 0.45,
    },
    primaryText: {
      color: colors.onAccent,
      fontSize: 13.5,
      fontFamily: 'sans-serif',
      fontWeight: '700',
    },
    secondaryButton: {
      marginTop: 12,
      height: 44,
      borderRadius: 14,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      backgroundColor: colors.indigoSoft,
    },
    secondaryText: {
      color: colors.indigo,
      fontSize: 13,
      fontFamily: 'sans-serif',
      fontWeight: '700',
    },
    urlBox: {
      marginTop: 16,
      paddingTop: 14,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.line,
    },
    urlLabel: {
      color: colors.muted,
      fontSize: 10.5,
      fontWeight: '600',
      marginBottom: 8,
    },
    urlRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    urlInput: {
      flex: 1,
      height: 40,
      borderRadius: 11,
      paddingHorizontal: 11,
      backgroundColor: colors.surfaceAlt,
      color: colors.text,
      fontSize: 11.5,
    },
    urlSaveBtn: {
      height: 40,
      paddingHorizontal: 14,
      borderRadius: 11,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.indigoSoft,
    },
    urlSaveText: {
      color: colors.indigo,
      fontSize: 12,
      fontWeight: '700',
    },
    urlHint: {
      marginTop: 6,
      color: colors.muted,
      fontSize: 10,
      lineHeight: 15,
    },
    privacyRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 5,
      marginTop: 14,
      paddingHorizontal: 4,
    },
    privacyText: {
      flex: 1,
      color: colors.subtle,
      fontSize: 9,
      fontFamily: 'sans-serif',
      lineHeight: 15,
    },
    ehallStatusRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 7,
    },
    ehallDot: {
      width: 8,
      height: 8,
      borderRadius: 4,
    },
    ehallStatusTitle: {
      color: colors.text,
      fontSize: 12.5,
      fontFamily: 'sans-serif',
      fontWeight: '700',
    },
    ehallStatusText: {
      marginTop: 8,
      color: colors.muted,
      fontSize: 10,
      fontFamily: 'sans-serif',
      lineHeight: 16,
    },
    ehallSyncText: {
      marginTop: 9,
      color: colors.subtle,
      fontSize: 9.5,
      fontFamily: 'sans-serif',
      lineHeight: 15,
    },
  })
}

function useStyles() {
  const { colors } = useTheme()
  return useMemo(() => createStyles(colors), [colors])
}
