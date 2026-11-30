import { defineConfig, minimal2023Preset } from "@vite-pwa/assets-generator/config"

// Generates the home-screen icons in public/ from the favicon: `npm run generate-pwa-assets`.
// Re-run it (and commit the PNGs) whenever favicon.svg changes.
// Maskable and Apple icons are cropped by the OS, so they get a full-bleed teal background
// with the house padded into the safe zone.
const teal = "#0f766e"

export default defineConfig({
  headLinkOptions: { preset: "2023" },
  preset: {
    ...minimal2023Preset,
    maskable: { ...minimal2023Preset.maskable, padding: 0.1, resizeOptions: { background: teal } },
    apple: { ...minimal2023Preset.apple, padding: 0.05, resizeOptions: { background: teal } },
  },
  images: ["public/favicon.svg"],
})
