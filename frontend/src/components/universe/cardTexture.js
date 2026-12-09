import { CanvasTexture, SRGBColorSpace } from 'three'
import { apiUrl } from '../../services/apiClient'

const W = 512
const H = 640
const PHOTO_H = 420
const COLORS = { lost: '#9b8afb', found: '#36d8f2' }

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

function fitText(ctx, text, max) {
  if (ctx.measureText(text).width <= max) return text
  let t = text
  while (t.length > 1 && ctx.measureText(`${t}…`).width > max) t = t.slice(0, -1)
  return `${t}…`
}

function draw(ctx, obj, img) {
  const accent = COLORS[obj.type] ?? '#36d8f2'
  ctx.clearRect(0, 0, W, H)
  roundRect(ctx, 0, 0, W, H, 28)
  ctx.fillStyle = '#121824'
  ctx.fill()
  ctx.save()
  roundRect(ctx, 0, 0, W, H, 28)
  ctx.clip()
  if (img) {
    // object-fit: cover
    const s = Math.max(W / img.width, PHOTO_H / img.height)
    const w = img.width * s
    const h = img.height * s
    ctx.drawImage(img, (W - w) / 2, (PHOTO_H - h) / 2, w, h)
  } else {
    const g = ctx.createLinearGradient(0, 0, W, PHOTO_H)
    g.addColorStop(0, '#1b2635')
    g.addColorStop(1, '#0d121b')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, W, PHOTO_H)
    ctx.fillStyle = '#66738a'
    ctx.font = '500 26px Inter, system-ui, sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText('No photo', W / 2, PHOTO_H / 2 + 8)
    ctx.textAlign = 'left'
  }
  const fade = ctx.createLinearGradient(0, PHOTO_H - 90, 0, PHOTO_H)
  fade.addColorStop(0, 'rgba(18,24,36,0)')
  fade.addColorStop(1, 'rgba(18,24,36,1)')
  ctx.fillStyle = fade
  ctx.fillRect(0, PHOTO_H - 90, W, 90)
  ctx.restore()

  // type pill
  ctx.font = '600 22px "JetBrains Mono", Consolas, monospace'
  const label = (obj.type ?? '').toUpperCase()
  const pw = ctx.measureText(label).width + 32
  roundRect(ctx, 28, PHOTO_H + 18, pw, 38, 19)
  ctx.fillStyle = `${accent}22`
  ctx.fill()
  ctx.fillStyle = accent
  ctx.fillText(label, 44, PHOTO_H + 45)

  ctx.fillStyle = '#e9eef7'
  ctx.font = '600 38px Inter, system-ui, sans-serif'
  ctx.fillText(fitText(ctx, obj.label ?? '', W - 56), 28, PHOTO_H + 110)
  ctx.fillStyle = '#929eae'
  ctx.font = '400 26px Inter, system-ui, sans-serif'
  ctx.fillText(fitText(ctx, obj.caption ?? '', W - 56), 28, PHOTO_H + 156)

  roundRect(ctx, 1.5, 1.5, W - 3, H - 3, 27)
  ctx.lineWidth = 3
  ctx.strokeStyle = `${accent}55`
  ctx.stroke()
}

/** One texture per object: the real report photo (via the backend proxy) plus its public label. */
export function createCardTexture(obj, onUpdate) {
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')
  const tex = new CanvasTexture(canvas)
  tex.colorSpace = SRGBColorSpace
  tex.anisotropy = 4
  draw(ctx, obj, null)
  let cancelled = false
  if (obj.imageUrl) {
    // The image proxy can fail transiently when many photos load at once: retry twice with backoff.
    const load = (attempt) => {
      const img = new Image()
      img.crossOrigin = 'anonymous'
      img.decoding = 'async'
      img.onload = () => {
        if (cancelled) return
        draw(ctx, obj, img)
        tex.needsUpdate = true
        onUpdate?.()
      }
      img.onerror = () => {
        if (!cancelled && attempt < 2) setTimeout(() => load(attempt + 1), 600 * (attempt + 1))
      }
      img.src = apiUrl(obj.imageUrl) + (attempt ? `${obj.imageUrl.includes('?') ? '&' : '?'}r=${attempt}` : '')
    }
    load(0)
  }
  return { texture: tex, aspect: W / H, dispose: () => { cancelled = true; tex.dispose() } }
}
