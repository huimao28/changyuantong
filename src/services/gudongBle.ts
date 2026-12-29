import { fromByteArray, toByteArray } from 'base64-js'
import { PermissionsAndroid, Platform } from 'react-native'
import type { BleManager, Characteristic, Device, Subscription } from 'react-native-ble-plx'
import {
  fetchGudongBleCommand,
  reportGudongBleResult,
  type GudongLockItem,
  type GudongSession,
} from './gudong'

const BLE_SERVICE_SHORT = 'fff0'
const BLE_WRITE_SHORT = '9999'
const BLE_NOTIFY_SHORT = '8888'
const BLE_SCAN_TIMEOUT_MS = 12000
const BLE_RESPONSE_TIMEOUT_MS = 8000

let sharedBleManager: BleManager | null = null

function getBleManager(): BleManager {
  if (sharedBleManager) return sharedBleManager
  try {
    // 动态加载，避免在 Expo Go 或不支持原生 BLE 的环境直接崩溃
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('react-native-ble-plx') as typeof import('react-native-ble-plx')
    sharedBleManager = new mod.BleManager()
    return sharedBleManager
  } catch {
    throw new Error('蓝牙开锁需要正式版 / Beta 安装包（含原生 BLE 模块），无法在 Expo Go 中运行')
  }
}

export function hexToBytes(hex: string): Uint8Array {
  const clean = hex.replace(/[^0-9a-fA-F]/g, '')
  if (!clean || clean.length % 2 !== 0) {
    throw new Error('蓝牙开锁指令格式无效（非合法十六进制字符串）')
  }
  const out = new Uint8Array(clean.length / 2)
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16)
  }
  return out
}

export function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase()
}

function matchesShortUuid(fullUuid: string, short4: string): boolean {
  const lower = fullUuid.toLowerCase().replace(/-/g, '')
  return (
    lower === short4 ||
    lower.startsWith(`0000${short4}`) ||
    lower.includes(short4)
  )
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

async function ensureBlePermissions(): Promise<void> {
  if (Platform.OS !== 'android') return
  const sdk = typeof Platform.Version === 'number' ? Platform.Version : Number(Platform.Version) || 31
  if (sdk >= 31) {
    const res = await PermissionsAndroid.requestMultiple([
      PermissionsAndroid.PERMISSIONS.BLUETOOTH_SCAN,
      PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT,
      PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
    ])
    const scanOk = res[PermissionsAndroid.PERMISSIONS.BLUETOOTH_SCAN] === PermissionsAndroid.RESULTS.GRANTED
    const connOk = res[PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT] === PermissionsAndroid.RESULTS.GRANTED
    if (!scanOk || !connOk) {
      throw new Error('需要授予「附近设备 / 蓝牙扫描与连接」权限才能蓝牙开锁')
    }
  } else {
    const loc = await PermissionsAndroid.request(
      PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
    )
    if (loc !== PermissionsAndroid.RESULTS.GRANTED) {
      throw new Error('Android 11 及以下需要授予位置权限才能扫描蓝牙门锁')
    }
  }
}

async function scanForLockDevice(manager: BleManager, targetName: string): Promise<Device> {
  const normalizedTarget = targetName.trim().toLowerCase()
  return new Promise<Device>((resolve, reject) => {
    let settled = false
    const timer = setTimeout(() => {
      if (settled) return
      settled = true
      manager.stopDeviceScan()
      reject(new Error(`未扫描到蓝牙门锁（${targetName}），请靠近门锁并确认蓝牙已开启`))
    }, BLE_SCAN_TIMEOUT_MS)

    manager.startDeviceScan(null, { allowDuplicates: false }, (error, device) => {
      if (settled) return
      if (error) {
        settled = true
        clearTimeout(timer)
        manager.stopDeviceScan()
        reject(new Error(error.message || '蓝牙扫描失败，请确认系统蓝牙已开启'))
        return
      }
      if (!device) return
      const name = (device.name || '').trim().toLowerCase()
      const localName = (device.localName || '').trim().toLowerCase()
      if (
        (name && (name === normalizedTarget || name.includes(normalizedTarget))) ||
        (localName && (localName === normalizedTarget || localName.includes(normalizedTarget)))
      ) {
        settled = true
        clearTimeout(timer)
        manager.stopDeviceScan()
        resolve(device)
      }
    })
  })
}

async function writeChunked(
  characteristic: Characteristic,
  payload: Uint8Array,
  chunkSize: number,
): Promise<void> {
  for (let offset = 0; offset < payload.length; offset += chunkSize) {
    const slice = payload.slice(offset, offset + chunkSize)
    const b64 = fromByteArray(slice)
    if (characteristic.isWritableWithoutResponse) {
      await characteristic.writeWithoutResponse(b64)
    } else {
      await characteristic.writeWithResponse(b64)
    }
    if (offset + chunkSize < payload.length) {
      await delay(25)
    }
  }
}

function parseReceiptFrame(buf: Uint8Array): { done: boolean; success: boolean; receiptHex: string } {
  // 查找帧头 0xFE
  let start = -1
  for (let i = 0; i < buf.length; i++) {
    if (buf[i] === 0xfe) {
      start = i
      break
    }
  }
  if (start < 0) return { done: false, success: false, receiptHex: '' }
  const frame = start > 0 ? buf.slice(start) : buf
  // 第 3 字节 (index 2) 必须为 0x66（开门应答），且至少 12 字节以读取倒数第 9 字节
  if (frame.length < 12 || frame[2] !== 0x66) {
    return { done: false, success: false, receiptHex: '' }
  }
  const statusByte = frame[frame.length - 9]
  return {
    done: true,
    success: statusByte === 0,
    receiptHex: bytesToHex(frame),
  }
}

export interface BleUnlockOutcome {
  success: boolean
  message: string
  receiptHex?: string
  session: GudongSession
}

export async function unlockGudongByBle(
  session: GudongSession,
  lock: Pick<GudongLockItem, 'locationID' | 'lockMacID' | 'peopleID' | 'name'>,
  onStage?: (stage: string) => void,
): Promise<BleUnlockOutcome> {
  if (!lock.lockMacID) {
    throw new Error('该设备未返回 lockMacID，暂不支持蓝牙开锁，请尝试远程开门或二维码开门')
  }

  onStage?.('检查蓝牙权限…')
  await ensureBlePermissions()

  const manager = getBleManager()
  const state = await manager.state()
  if (state !== 'PoweredOn') {
    throw new Error('请先在手机控制中心开启蓝牙后再试')
  }

  onStage?.('获取蓝牙开锁指令…')
  const { command, session: activeSession } = await fetchGudongBleCommand(session, {
    lockMacID: lock.lockMacID,
    locationID: lock.locationID,
  })
  const orderBytes = hexToBytes(command.orderKey[0])

  onStage?.(`扫描门锁 ${command.bluetoothMac}…`)
  const scanned = await scanForLockDevice(manager, command.bluetoothMac)

  let connected: Device | null = null
  let notifySub: Subscription | null = null

  try {
    onStage?.('连接门锁…')
    connected = await scanned.connect({ timeout: 10000 })

    let chunkSize = 20
    if (Platform.OS === 'android') {
      try {
        const withMtu = await connected.requestMTU(160)
        const negotiated = withMtu.mtu ?? 23
        chunkSize = negotiated >= 160 ? 157 : negotiated > 23 ? negotiated - 3 : 20
      } catch {
        chunkSize = 20
      }
    }

    await connected.discoverAllServicesAndCharacteristics()
    const services = await connected.services()
    const targetService = services.find((s) => matchesShortUuid(s.uuid, BLE_SERVICE_SHORT))
    if (!targetService) {
      throw new Error('未在门锁中找到 FFF0 蓝牙服务')
    }

    const chars = await targetService.characteristics()
    const writeChar = chars.find((c) => matchesShortUuid(c.uuid, BLE_WRITE_SHORT))
    const notifyChar = chars.find((c) => matchesShortUuid(c.uuid, BLE_NOTIFY_SHORT))
    if (!writeChar || !notifyChar) {
      throw new Error('门锁缺少 9999 写特征或 8888 通知特征')
    }

    let accBytes = new Uint8Array(0)
    const receiptPromise = new Promise<{ success: boolean; receiptHex: string }>((resolve, reject) => {
      let finished = false
      const timer = setTimeout(() => {
        if (finished) return
        finished = true
        reject(new Error('等待门锁蓝牙回执超时，请贴近门锁重试'))
      }, BLE_RESPONSE_TIMEOUT_MS)

      notifySub = notifyChar.monitor((err, char) => {
        if (finished) return
        if (err) {
          finished = true
          clearTimeout(timer)
          reject(new Error(err.message || '监听门锁通知特征失败'))
          return
        }
        if (!char?.value) return
        const incoming = toByteArray(char.value)
        const merged = new Uint8Array(accBytes.length + incoming.length)
        merged.set(accBytes, 0)
        merged.set(incoming, accBytes.length)
        accBytes = merged

        const parsed = parseReceiptFrame(accBytes)
        if (parsed.done) {
          finished = true
          clearTimeout(timer)
          resolve({ success: parsed.success, receiptHex: parsed.receiptHex })
        }
      })
    })

    // 开启 notify 后写入 orderKey[0]，MTU 写入失败时自动回退 20 字节分片
    onStage?.('发送蓝牙开锁指令…')
    try {
      await writeChunked(writeChar, orderBytes, chunkSize)
    } catch {
      if (chunkSize > 20) {
        await writeChunked(writeChar, orderBytes, 20)
      } else {
        throw new Error('写入蓝牙开锁指令失败，请靠近门锁重试')
      }
    }

    onStage?.('等待门锁应答…')
    const receipt = await receiptPromise

    onStage?.('上报开锁回执…')
    const finalSession = await reportGudongBleResult(activeSession, {
      locationID: lock.locationID,
      lockMacID: lock.lockMacID,
      peopleID: lock.peopleID,
      success: receipt.success,
      receiptHex: receipt.receiptHex,
    })

    return {
      success: receipt.success,
      message: receipt.success ? '蓝牙开锁成功' : '门锁返回开锁失败，请重试',
      receiptHex: receipt.receiptHex,
      session: finalSession,
    }
  } finally {
    try {
      ;(notifySub as Subscription | null)?.remove()
    } catch {
      /* 忽略取消监听异常 */
    }
    if (connected) {
      await connected.cancelConnection().catch(() => undefined)
    }
  }
}
