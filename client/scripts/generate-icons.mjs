// Generates every app icon, web and mobile, from the No Butler logo: `npm run generate-icons`.
// Re-run it and commit the output whenever the logo changes. The path data below is the
// logo's (80x80 artboard); mobile/src/components/layout/Logo.tsx draws the same paths.
//
// Variants:
// - rounded: the logo as designed, a rounded teal square. Favicons, PWA icons, in-app logo.
// - bleed: a full-bleed teal square for icons the OS crops to its own shape (iOS, maskable,
//   Apple touch). The body is extended past the bottom edge so it still reads as running off
//   the icon when the art is scaled down into the platform's safe zone.
// - figure: the black figure alone on transparent, for Android adaptive foreground/monochrome.
import { writeFile } from "node:fs/promises"
import { dirname, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import sharp from "sharp"

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..")
const teal = "#38d4bf"

const shoulder = "m 20.25,65 c 0,0 9.25,0 14.75,8 5.5,8 8.25,12.25 8.25,12.25 L 2.5,82.5 l 11,-7.75 z"
const outline = "m 4.5774127,80.145325 c 0,0 10.3418093,-8.957481 13.3029353,-14.928966 2.798243,-5.643011 2.990872,-12.278826 3.621061,-18.545931 0.933644,-9.284902 -0.974396,-21.362321 0.21315,-27.994365 1.376631,-7.68805 5.912155,-10.931067 11.29456,-12.6941277 5.848721,-1.9158071 12.875562,1.0850846 18.055619,3.8594377 5.801222,3.107039 15.350258,12.507618 15.350258,12.507618 l -5.401017,6.680204 c 0,0 2.556398,9.927395 1.979747,14.906618 -0.408481,3.527122 -1.978965,7.796017 -3.778691,9.959343 -0.916319,1.101444 -3.145481,2.886707 -4.99319,3.820665 -2.136564,1.079964 -3.338579,3.258814 -3.338579,3.258814 0,0 -0.420692,-2.773734 1.279188,-4.121828 3.85062,-3.053747 6.395182,-8.012364 7.248729,-12.857897 C 60.275639,39.087447 56.96139,29.247949 56.96139,29.247949 l 4.402302,-6.753751 c 0,0 -8.2836,-7.958463 -13.170838,-10.589596 C 43.881937,9.5837421 38.124455,7.5619259 33.460722,9.3239303 29.237434,10.919531 25.824701,15.457608 24.997991,19.898482 c -1.2126,6.513781 0.725076,18.707141 -0.09026,28.007276 C 24.332623,54.465663 24.4179,61.451078 21.533,67.370576 19.042186,72.481453 10.091373,80.020325 10.091373,80.020325 Z"
const check = "m 33.042882,28.723 6.653921,6.457629 9.758628,-14.019684 -2.696029,-2.242947 -7.594204,10.878372 -3.960244,-3.556439 z"
const bowtie = "m 49.109867,70.514457 c 0,0 -4.895563,2.969982 -7.532235,2.626247 -0.340907,-0.04444 -0.672819,-0.285884 -0.854272,-0.57789 -1.088634,-1.7519 -0.838813,-6.130653 -0.838813,-6.130653 0,0 -0.05001,-4.440128 1.227812,-6.055277 0.221805,-0.280358 0.61821,-0.485601 0.973844,-0.449232 2.881658,0.294696 6.990797,5.16197 6.990797,5.16197 0,0 4.158821,-4.850846 7.053653,-5.139874 0.339339,-0.03388 0.715992,0.161335 0.929649,0.427135 1.294096,1.60992 1.3162,6.055277 1.3162,6.055277 0,0 0.301238,4.411769 -0.838813,6.130653 -0.157969,0.238173 -0.458007,0.377191 -0.737368,0.437509 -2.131787,0.460282 -6.530966,-1.992431 -6.530966,-1.992431"
// Continues the neck and shoulder lines down and out of frame (only seen when the art is scaled down)
const bodyExtension = "M 4.58,80.15 L 10.09,80.02 35,73 43.25,85.25 70,125 -45,125 Z"

const roundedSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80">
  <defs><clipPath id="nb-clip"><rect width="80" height="80" rx="7"/></clipPath></defs>
  <rect width="80" height="80" rx="7" fill="${teal}"/>
  <g clip-path="url(#nb-clip)">
    <path d="${shoulder}"/>
    <path d="${outline}"/>
  </g>
  <path d="${check}"/>
  <path d="${bowtie}"/>
</svg>
`

/** The logo art scaled about its center to `scale` of the canvas, body running off the bottom */
const bleedSvg = ({ scale, background }) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80">
  ${background ? `<rect width="80" height="80" fill="${background}"/>` : ""}
  <g transform="translate(40 40) scale(${scale}) translate(-40 -40)">
    <path d="${bodyExtension}"/>
    <path d="${shoulder}"/>
    <path d="${outline}"/>
    <path d="${check}"/>
    <path d="${bowtie}"/>
  </g>
</svg>
`

const png = (svg, size, { flatten } = {}) => {
  let image = sharp(Buffer.from(svg), { density: 72 * (size / 80) * 4 }).resize(size, size)
  if (flatten) image = image.flatten({ background: flatten })
  return image.png({ compressionLevel: 9 }).toBuffer()
}

/** A single-image .ico wrapping a PNG, which every current browser reads */
const ico = (pngData, size) => {
  const header = Buffer.alloc(22)
  header.writeUInt16LE(0, 0) // reserved
  header.writeUInt16LE(1, 2) // type: icon
  header.writeUInt16LE(1, 4) // image count
  header.writeUInt8(size, 6)
  header.writeUInt8(size, 7)
  header.writeUInt16LE(1, 12) // color planes
  header.writeUInt16LE(32, 14) // bits per pixel
  header.writeUInt32LE(pngData.length, 16)
  header.writeUInt32LE(22, 18) // image data offset
  return Buffer.concat([header, pngData])
}

// Maskable icons keep a circle of 80% diameter; 0.8 keeps the head, nose and bow tie inside it.
// Android adaptive icons keep a 66/108 circle; 0.64 does the same there.
const outputs = {
  "client/public/favicon.svg": roundedSvg,
  "client/public/favicon.ico": ico(await png(roundedSvg, 48), 48),
  "client/public/pwa-64x64.png": await png(roundedSvg, 64),
  "client/public/pwa-192x192.png": await png(roundedSvg, 192),
  "client/public/pwa-512x512.png": await png(roundedSvg, 512),
  "client/public/maskable-icon-512x512.png": await png(bleedSvg({ scale: 0.8, background: teal }), 512),
  "client/public/apple-touch-icon-180x180.png": await png(bleedSvg({ scale: 1, background: teal }), 180, { flatten: teal }),
  "mobile/assets/icon.png": await png(bleedSvg({ scale: 1, background: teal }), 1024, { flatten: teal }),
  "mobile/assets/favicon.png": await png(roundedSvg, 48),
  "mobile/assets/splash-icon.png": await png(roundedSvg, 1024),
  "mobile/assets/android-icon-foreground.png": await png(bleedSvg({ scale: 0.64 }), 512),
  "mobile/assets/android-icon-background.png": await png(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80"><rect width="80" height="80" fill="${teal}"/></svg>`, 512),
  "mobile/assets/android-icon-monochrome.png": await png(bleedSvg({ scale: 0.64 }), 432),
}

for (const [path, data] of Object.entries(outputs)) {
  await writeFile(resolve(root, path), data)
  console.log(`wrote ${path}`)
}
