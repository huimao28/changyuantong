import { useEffect, useRef } from 'react'
import { AppState } from 'react-native'
import {
  ensureNotificationHandler,
  recordCachedBalance,
  runLowBalanceCheck,
} from '../services/lowBalanceAlert'
import { useUtility } from '../state/UtilityProvider'

/**
 * 轻量低余额检查器：仅在打开 App 或回到前台时按 30 分钟节流检查，
 * 不注册任何后台常驻服务，不滥用后台权限。
 */
export function LowBalanceWatcher() {
  const { card, elec } = useUtility()
  const cardBalanceRef = useRef<number | null>(null)
  const elecSurplusRef = useRef<number | null>(null)
  const elecUnitRef = useRef<string>('度')

  useEffect(() => {
    ensureNotificationHandler()
  }, [])

  useEffect(() => {
    if (typeof card?.balance === 'number' && Number.isFinite(card.balance)) {
      cardBalanceRef.current = card.balance
      void recordCachedBalance('card', card.balance, '元')
    } else {
      cardBalanceRef.current = null
    }
  }, [card?.balance])

  useEffect(() => {
    if (typeof elec?.surplus === 'number' && Number.isFinite(elec.surplus)) {
      elecSurplusRef.current = elec.surplus
      elecUnitRef.current = elec.unit || '度'
      void recordCachedBalance('elec', elec.surplus, elec.unit || '度')
    } else {
      elecSurplusRef.current = null
    }
  }, [elec?.surplus, elec?.unit])

  useEffect(() => {
    const timer = setTimeout(() => {
      void runLowBalanceCheck({
        cardBalance: cardBalanceRef.current,
        elecSurplus: elecSurplusRef.current,
        elecUnit: elecUnitRef.current,
        refreshRemote: true,
      })
    }, 4500)

    let prevState: string = AppState.currentState ?? 'active'
    const sub = AppState.addEventListener('change', (nextState) => {
      if (prevState !== 'active' && nextState === 'active') {
        void runLowBalanceCheck({
          cardBalance: cardBalanceRef.current,
          elecSurplus: elecSurplusRef.current,
          elecUnit: elecUnitRef.current,
          refreshRemote: true,
        })
      }
      prevState = nextState
    })

    return () => {
      clearTimeout(timer)
      sub.remove()
    }
  }, [])

  return null
}
