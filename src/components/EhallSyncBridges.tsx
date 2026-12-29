import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AppState, StyleSheet, View } from 'react-native'
import { WebView, type WebViewMessageEvent, type WebViewNavigation } from 'react-native-webview'
import { EHALL_HOME_URL } from '../services/hbeu'
import {
  autoTermParams,
  semesterLabel,
} from '../services/jwxt'
import {
  buildTimetableScript,
  type JwxtBridgePayload,
} from '../services/jwxtScripts'
import { useApp } from '../state/AppProvider'
import { useUtility } from '../state/UtilityProvider'
import { friendlyError } from '../utils/errors'

const HIDDEN_STYLES = StyleSheet.create({
  wrap: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: 1,
    height: 1,
    opacity: 0,
  },
  web: {
    width: 1,
    height: 1,
  },
})

const JWGLXT_RE = /\/jwglxt(?:\/|$)/i

async function classifyTimetableFailure(fallbackMessage: string): Promise<string> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 5000)
  try {
    const res = await fetch(EHALL_HOME_URL, {
      method: 'GET',
      signal: controller.signal,
      headers: { Accept: 'text/html,application/xhtml+xml' },
    })
    if (res.status < 500) {
      return '无法访问校内正方教务系统：常德学院教务系统仅支持校园网访问，请连接校园网后重试。'
    }
  } catch {
    // 融合门户本身也访问不到时保留原来的网络错误提示
  } finally {
    clearTimeout(timer)
  }
  return fallbackMessage
}

export function EhallSyncBridges() {
  return <EhallTimetableBridge />
}

function EhallTimetableBridge() {
  const {
    hydrated,
    autoSync,
    jwxtUrl,
    ehallSyncTick,
    applyEhallTimetable,
    syncEhallTimetable,
    failEhallSync,
  } = useApp()
  const { hydrated: utilityHydrated, ehallLogged } = useUtility()
  const [closedTick, setClosedTick] = useState(0)
  const webRef = useRef<WebView<Record<string, unknown>>>(null)
  const injectedTickRef = useRef(0)
  const doneTickRef = useRef(0)
  const navUrlRef = useRef('')
  const lastAutoRef = useRef(0)
  const activeTickRef = useRef(0)
  const fallback = useMemo(() => autoTermParams(), [])
  const hasConfiguredJwxt = JWGLXT_RE.test(jwxtUrl || '')
  const script = useMemo(
    () => buildTimetableScript(jwxtUrl || EHALL_HOME_URL, fallback),
    [fallback, jwxtUrl],
  )
  const active =
    ehallSyncTick > 0 && closedTick !== ehallSyncTick && ehallLogged && hasConfiguredJwxt

  useEffect(() => {
    activeTickRef.current = active ? ehallSyncTick : 0
  }, [active, ehallSyncTick])

  // 如果用户点击了手动同步，但尚未保存过校内教务 URL，立即给出清晰引导
  useEffect(() => {
    if (ehallSyncTick > 0 && doneTickRef.current !== ehallSyncTick && ehallLogged && !hasConfiguredJwxt) {
      doneTickRef.current = ehallSyncTick
      failEhallSync('尚未记录校内正方教务地址，请连接校园网后在「导入课表」中打开融合门户进入教务系统自动提取。')
    }
  }, [ehallLogged, ehallSyncTick, failEhallSync, hasConfiguredJwxt])

  const autoTrigger = useCallback(() => {
    if (!hydrated || !utilityHydrated || !ehallLogged || !autoSync || !hasConfiguredJwxt) return
    const now = Date.now()
    if (now - lastAutoRef.current < 5 * 60 * 1000) return
    lastAutoRef.current = now
    syncEhallTimetable()
  }, [hydrated, utilityHydrated, ehallLogged, autoSync, hasConfiguredJwxt, syncEhallTimetable])

  useEffect(() => {
    autoTrigger()
  }, [autoTrigger])

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active') return
      const now = Date.now()
      if (!ehallLogged || !hasConfiguredJwxt) return
      if (now - lastAutoRef.current < 10 * 60 * 1000) return
      autoTrigger()
    })
    return () => sub.remove()
  }, [autoTrigger, ehallLogged, hasConfiguredJwxt])

  const closeTick = useCallback((tick: number) => {
    doneTickRef.current = tick
    setClosedTick(tick)
  }, [])

  const finishWithError = useCallback(
    (message: string) => {
      const tick = activeTickRef.current
      if (!tick) return
      closeTick(tick)
      failEhallSync(message)
    },
    [closeTick, failEhallSync],
  )

  const failWithProbe = useCallback(
    (fallbackMessage: string) => {
      void classifyTimetableFailure(fallbackMessage).then(finishWithError)
    },
    [finishWithError],
  )

  useEffect(() => {
    if (!active) return undefined
    const tick = ehallSyncTick
    const timer = setTimeout(() => {
      if (doneTickRef.current === tick) return
      failWithProbe('同步课表超时，请确认已连接常德学院校园网；若融合门户登录已过期，请重新登录。')
    }, 22000)
    return () => clearTimeout(timer)
  }, [active, ehallSyncTick, failWithProbe])

  const runScript = useCallback(() => {
    const tick = activeTickRef.current
    if (!tick || doneTickRef.current === tick) return
    if (!JWGLXT_RE.test(navUrlRef.current)) return
    if (/login_slogin/i.test(navUrlRef.current)) return
    if (injectedTickRef.current === tick) return
    injectedTickRef.current = tick
    webRef.current?.injectJavaScript(script)
  }, [script])

  const onNavigation = useCallback(
    (nav: WebViewNavigation) => {
      navUrlRef.current = nav.url || ''
      if (
        !nav.loading &&
        JWGLXT_RE.test(nav.url || '') &&
        !/login_slogin/i.test(nav.url || '')
      ) {
        setTimeout(runScript, 150)
      }
    },
    [runScript],
  )

  const onMessage = useCallback(
    (event: WebViewMessageEvent) => {
      const tick = activeTickRef.current
      if (!tick || doneTickRef.current === tick) return
      const data = event.nativeEvent.data || ''
      let msg: { type?: string } & JwxtBridgePayload
      try {
        msg = JSON.parse(data) as { type?: string } & JwxtBridgePayload
      } catch {
        return
      }
      if (msg.type !== 'zk-kb') return
      if (msg.error) {
        const expired = /失效|登录/.test(msg.error)
        if (expired) {
          finishWithError('融合门户登录已失效，请重新登录后再同步课表。')
        } else {
          failWithProbe(msg.error)
        }
        return
      }
      try {
        applyEhallTimetable(String(msg.text ?? ''), {
          url: navUrlRef.current || jwxtUrl,
          semester: semesterLabel(msg.xnm || fallback.xnm, msg.xqm || fallback.xqm),
          college: msg.college,
        })
        closeTick(tick)
      } catch (err) {
        finishWithError(friendlyError(err, '课表同步失败，请稍后重试。'))
      }
    },
    [
      applyEhallTimetable,
      closeTick,
      failWithProbe,
      fallback,
      finishWithError,
      jwxtUrl,
    ],
  )

  if (!active) return null

  return (
    <View style={HIDDEN_STYLES.wrap} pointerEvents="none">
      <WebView<Record<string, unknown>>
        key={`timetable-${ehallSyncTick}`}
        ref={webRef}
        source={{ uri: jwxtUrl }}
        style={HIDDEN_STYLES.web}
        originWhitelist={['*']}
        javaScriptEnabled
        domStorageEnabled
        sharedCookiesEnabled
        thirdPartyCookiesEnabled
        cacheEnabled={false}
        mixedContentMode="compatibility"
        setSupportMultipleWindows={false}
        onNavigationStateChange={onNavigation}
        onLoadEnd={runScript}
        onMessage={onMessage}
        onError={() => {
          failWithProbe('无法连接校内正方教务系统，请确认已连接校园网后重试。')
        }}
      />
    </View>
  )
}
