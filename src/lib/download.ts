// Save a file from the browser. On an iPhone home-screen app a plain download
// link can go nowhere, so use the share sheet there ("Save to Files").

function isIosStandalone(): boolean {
  const nav = navigator as Navigator & { standalone?: boolean }
  return /iPhone|iPad|iPod/.test(navigator.userAgent) && (nav.standalone === true || matchMedia('(display-mode: standalone)').matches)
}

export async function saveFile(blob: Blob, filename: string): Promise<void> {
  const file = new File([blob], filename, { type: blob.type || 'application/octet-stream' })
  if (isIosStandalone() && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: filename })
      return
    } catch (e) {
      if ((e as Error).name === 'AbortError') return
      // fall through to a normal download
    }
  }
  const url = URL.createObjectURL(file)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 30_000)
}
