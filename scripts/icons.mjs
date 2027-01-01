import sharp from 'sharp'
import { readFileSync } from 'node:fs'
const svg = readFileSync('public/favicon.svg')
const full = readFileSync('public/favicon.svg', 'utf8').replace('rx="116"', 'rx="0"')
await sharp(svg).resize(192).png().toFile('public/pwa-192.png')
await sharp(svg).resize(512).png().toFile('public/pwa-512.png')
await sharp(Buffer.from(full)).resize(512).png().toFile('public/pwa-maskable-512.png')
await sharp(Buffer.from(full)).resize(180).png().toFile('public/apple-touch-icon.png')
