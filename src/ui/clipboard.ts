// Copying, told truthfully. A plain-http page (and a web view on one) has no `navigator.clipboard`,
// so the selection command is the fallback. False means nothing was copied.
export async function copyText(text: string): Promise<boolean> {
  const clipboard = globalThis.navigator?.clipboard
  if (clipboard) {
    try {
      await clipboard.writeText(text)
      return true
    } catch {
      // Refused (permission, focus): try the older way.
    }
  }
  const area = document.createElement("textarea")
  area.value = text
  area.readOnly = true
  area.className = "sr-only"
  const focused = document.activeElement as HTMLElement | null
  document.body.appendChild(area)
  try {
    area.select()
    area.setSelectionRange(0, text.length)
    return document.execCommand?.("copy") === true
  } catch {
    return false
  } finally {
    area.remove()
    focused?.focus?.()
  }
}
