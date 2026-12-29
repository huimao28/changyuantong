import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { homedir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const appJson = JSON.parse(readFileSync(join(root, 'app.json'), 'utf8'))
const versionName = appJson.expo.version
const versionCode = appJson.expo.android.versionCode
const releaseDir = join(root, 'android', 'app', 'build', 'outputs', 'apk', 'release')
const input = existsSync(join(releaseDir, 'app-release.apk'))
  ? join(releaseDir, 'app-release.apk')
  : join(releaseDir, 'app-release-unsigned.apk')
const builds = join(root, 'builds')
const aligned = join(builds, '.changyuantong-aligned.apk')
const output = join(builds, `changyuantong-${versionName}.apk`)

if (!existsSync(input)) {
  console.error('no apk', input)
  process.exit(1)
}

const sdk =
  process.env.ANDROID_HOME ||
  process.env.ANDROID_SDK_ROOT ||
  join(homedir(), 'AppData', 'Local', 'Android', 'Sdk')
const btRoot = join(sdk, 'build-tools')
const bt = readdirSync(btRoot)
  .filter((n) => /^\d+\.\d+\.\d+$/.test(n))
  .sort((a, b) => {
    const [a1, a2, a3] = a.split('.').map(Number)
    const [b1, b2, b3] = b.split('.').map(Number)
    return b1 - a1 || b2 - a2 || b3 - a3
  })[0]
const isWin = process.platform === 'win32'
const zipalign = join(btRoot, bt, isWin ? 'zipalign.exe' : 'zipalign')
const apksignerJar = join(btRoot, bt, 'lib', 'apksigner.jar')
const java = process.env.JAVA_HOME
  ? join(process.env.JAVA_HOME, 'bin', isWin ? 'java.exe' : 'java')
  : 'java'

const credentialsDir = join(root, 'credentials')
const propertiesFile = join(credentialsDir, 'keystore.properties')
const properties = {}
for (const line of readFileSync(propertiesFile, 'utf8').split(/\r?\n/)) {
  const [key, ...rest] = line.split('=')
  if (key && rest.length) properties[key.trim()] = rest.join('=').trim()
}
const keystore = join(credentialsDir, properties.storeFile)

mkdirSync(builds, { recursive: true })
rmSync(aligned, { force: true })
rmSync(output, { force: true })

const env = {
  ...process.env,
  CYT_STORE_PASSWORD: properties.storePassword,
  CYT_KEY_PASSWORD: properties.keyPassword,
}
function run(cmd, args) {
  const r = spawnSync(cmd, args, { stdio: 'inherit', env, shell: isWin })
  if (r.status !== 0) {
    console.error('fail', cmd)
    process.exit(r.status || 1)
  }
}
run(zipalign, ['-f', '-p', '4', input, aligned])
run(java, [
  '-jar',
  apksignerJar,
  'sign',
  '--ks',
  keystore,
  '--ks-key-alias',
  properties.keyAlias,
  '--ks-pass',
  'env:CYT_STORE_PASSWORD',
  '--key-pass',
  'env:CYT_KEY_PASSWORD',
  '--out',
  output,
  aligned,
])
run(java, ['-jar', apksignerJar, 'verify', '--print-certs', output])
rmSync(aligned, { force: true })
console.log('signed:', output, (statSync(output).size / 1024 / 1024).toFixed(1) + ' MB')
console.log('versionName', versionName, 'versionCode', versionCode)