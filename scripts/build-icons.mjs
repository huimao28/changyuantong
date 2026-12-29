import { statSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const assets = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'assets')
const source = join(assets, 'app-icon-source.png')

const base = sharp(source).resize(1024, 1024, { fit: 'cover' }).png()
const baseBuffer = await base.toBuffer()

// Full-bleed app icon
await sharp(baseBuffer).toFile(join(assets, 'icon.png'))

// Favicon
await sharp(baseBuffer).resize(64, 64).png().toFile(join(assets, 'favicon.png'))

// Splash mark: M3 Expressive rounded-square card with transparent corners
const splashSize = 768
const splashRadius = 184
const splashRect = await sharp(baseBuffer)
  .resize(splashSize, splashSize)
  .composite([
    {
      input: Buffer.from(
        `<svg width="${splashSize}" height="${splashSize}"><rect width="${splashSize}" height="${splashSize}" rx="${splashRadius}" ry="${splashRadius}" fill="#fff"/></svg>`,
      ),
      blend: 'dest-in',
    },
  ])
  .png()
  .toBuffer()
await sharp({
  create: { width: 1024, height: 1024, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
})
  .composite([{ input: splashRect, left: 128, top: 128 }])
  .png()
  .toFile(join(assets, 'splash-icon.png'))

// Adaptive foreground: clean crimson gradient backdrop + centered emblem inside Android safe zone
const bgSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#B52A32"/><stop offset="100%" stop-color="#7F151C"/></linearGradient></defs><rect width="1024" height="1024" fill="url(#g)"/></svg>`
const sceneSize = 800
const scene = await sharp(baseBuffer)
  .resize(sceneSize, sceneSize)
  .composite([
    {
      input: Buffer.from(
        `<svg width="${sceneSize}" height="${sceneSize}"><defs><filter id="f"><feGaussianBlur stdDeviation="18"/></filter></defs><rect x="24" y="24" width="${sceneSize - 48}" height="${sceneSize - 48}" rx="200" ry="200" fill="#fff" filter="url(#f)"/></svg>`,
      ),
      blend: 'dest-in',
    },
  ])
  .png()
  .toBuffer()
await sharp(Buffer.from(bgSvg))
  .composite([{ input: scene, left: (1024 - sceneSize) / 2, top: (1024 - sceneSize) / 2 }])
  .png()
  .toFile(join(assets, 'android-icon-foreground.png'))

// Material You Monochrome icon (Android 13+): extract luminous ivory ring + 「德」 silhouette
// scaled safely inside the 66% adaptive safe zone as crisp white on transparent background.
const monoSize = 740
const monoMask = await sharp(baseBuffer)
  .resize(monoSize, monoSize)
  .extractChannel('blue')
  .linear(3.4, -520)
  .png()
  .toBuffer()

const monoWhite = await sharp({
  create: { width: monoSize, height: monoSize, channels: 3, background: { r: 255, g: 255, b: 255 } },
})
  .joinChannel(monoMask)
  .png()
  .toBuffer()

await sharp({
  create: { width: 1024, height: 1024, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
})
  .composite([{ input: monoWhite, left: (1024 - monoSize) / 2, top: (1024 - monoSize) / 2 }])
  .png()
  .toFile(join(assets, 'android-icon-monochrome.png'))

for (const name of [
  'icon.png',
  'favicon.png',
  'splash-icon.png',
  'android-icon-foreground.png',
  'android-icon-monochrome.png',
]) {
  const fileInfo = statSync(join(assets, name))
  console.log(`${name.padEnd(30)} ${(fileInfo.size / 1024).toFixed(0)} KB`)
}
