import { Platform } from 'react-native'
import { requireOptionalNativeModule } from 'expo'

type PredictiveBackNative = {
  setEnabled: (enabled: boolean) => void
  addListener: (event: 'onCommit', listener: () => void) => { remove: () => void }
}

const native =
  Platform.OS === 'android'
    ? requireOptionalNativeModule<PredictiveBackNative>('PredictiveBack')
    : null

/** 谷歌式预测式返回（原生模块，见 modules/predictive-back）。无模块时静默降级。 */
export const predictiveBack = {
  setEnabled(enabled: boolean) {
    try {
      native?.setEnabled(enabled)
    } catch {
      /* 旧包无此模块时忽略 */
    }
  },
  onCommit(listener: () => void) {
    try {
      return native?.addListener('onCommit', listener) ?? { remove: () => undefined }
    } catch {
      return { remove: () => undefined }
    }
  },
}
