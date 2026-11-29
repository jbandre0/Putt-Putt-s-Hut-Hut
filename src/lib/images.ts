// Browser-side photo compression. Free Supabase storage is about 1 GB, so
// every photo is shrunk before upload: about 1200px on the long edge, WebP when
// the browser can encode it (JPEG otherwise), aiming near 150 KB, plus a small
// thumbnail for grids.

export const MAIN_MAX_EDGE = 1200
export const THUMB_MAX_EDGE = 320
export const TARGET_BYTES = 160 * 1024

/** Scale (w, h) down so the long edge is at most `max`. Never upscales. */
export function fitWithin(w: number, h: number, max: number): { w: number; h: number } {
  const long = Math.max(w, h)
  if (long <= max) return { w: Math.round(w), h: Math.round(h) }
  const s = max / long
  return { w: Math.max(1, Math.round(w * s)), h: Math.max(1, Math.round(h * s)) }
}

/** Thumbnail path that sits next to a main photo path. */
export function thumbPath(path: string): string {
  return path.replace(/(\.[a-z0-9]+)?$/i, (ext) => `.thumb${ext || ''}`)
}

export interface CompressedPhoto {
  main: Blob
  thumb: Blob
  ext: 'webp' | 'jpg'
  width: number
  height: number
}

function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality))
}

async function decode(file: Blob): Promise<ImageBitmap | HTMLImageElement> {
  if ('createImageBitmap' in window) {
    try {
      return await createImageBitmap(file, { imageOrientation: 'from-image' })
    } catch {
      // fall through to <img>, which some Safari versions handle better
    }
  }
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.decoding = 'async'
    img.src = url
    await img.decode()
    return img
  } finally {
    URL.revokeObjectURL(url)
  }
}

function draw(src: ImageBitmap | HTMLImageElement, max: number): HTMLCanvasElement {
  const sw = 'naturalWidth' in src ? src.naturalWidth : src.width
  const sh = 'naturalHeight' in src ? src.naturalHeight : src.height
  const { w, h } = fitWithin(sw, sh, max)
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')!
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(src, 0, 0, w, h)
  return canvas
}

let webpSupport: boolean | null = null
async function canEncodeWebp(): Promise<boolean> {
  if (webpSupport != null) return webpSupport
  const c = document.createElement('canvas')
  c.width = c.height = 2
  const b = await canvasToBlob(c, 'image/webp', 0.8)
  webpSupport = b?.type === 'image/webp'
  return webpSupport
}

async function encode(canvas: HTMLCanvasElement, type: string, qualities: number[], target: number): Promise<Blob> {
  let last: Blob | null = null
  for (const q of qualities) {
    last = await canvasToBlob(canvas, type, q)
    if (!last) break
    if (last.size <= target) return last
  }
  if (!last) throw new Error("This browser couldn't process the photo.")
  return last
}

export async function compressPhoto(file: Blob): Promise<CompressedPhoto> {
  let src: ImageBitmap | HTMLImageElement
  try {
    src = await decode(file)
  } catch {
    throw new Error("That photo format can't be opened here. Try a JPEG or PNG.")
  }
  const webp = await canEncodeWebp()
  const type = webp ? 'image/webp' : 'image/jpeg'
  const mainCanvas = draw(src, MAIN_MAX_EDGE)
  const thumbCanvas = draw(src, THUMB_MAX_EDGE)
  if ('close' in src) src.close()
  const main = await encode(mainCanvas, type, [0.82, 0.74, 0.66, 0.58], TARGET_BYTES)
  const thumb = await encode(thumbCanvas, type, [0.72, 0.6], 30 * 1024)
  return { main, thumb, ext: webp ? 'webp' : 'jpg', width: mainCanvas.width, height: mainCanvas.height }
}
