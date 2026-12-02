/**
 * Copies the page's styles into the pop-up's document: readable sheets as
 * <style> (their rules joined), cross-origin ones (the Google Fonts sheet) as
 * <link>, plus the preconnect tags, so fonts load there as on the page.
 */
export function copyStyles(from: Document, to: Document, sheets: StyleSheetList = from.styleSheets) {
  for (const l of from.head.querySelectorAll('link[rel="preconnect"]')) to.head.append(l.cloneNode(true))
  for (const sheet of [...sheets] as CSSStyleSheet[]) {
    try {
      const css = [...sheet.cssRules].map((r) => r.cssText).join('\n')
      const style = to.createElement('style')
      style.textContent = css
      to.head.append(style)
    } catch {
      if (!sheet.href) continue
      const link = to.createElement('link')
      link.rel = 'stylesheet'
      link.href = sheet.href
      to.head.append(link)
    }
  }
}

/** Keeps copying: styles the page adds later (Vite dev, lazy chunks) are mirrored. Returns the disconnect. */
export function mirrorStyles(from: Document, to: Document): () => void {
  if (typeof MutationObserver === 'undefined') return () => {}
  const obs = new MutationObserver((records) => {
    for (const r of records) {
      for (const n of r.addedNodes) {
        if (!(n instanceof HTMLElement)) continue
        if (n.tagName === 'STYLE' || (n.tagName === 'LINK' && (n as HTMLLinkElement).rel === 'stylesheet')) to.head.append(n.cloneNode(true))
      }
    }
  })
  obs.observe(from.head, { childList: true })
  return () => obs.disconnect()
}
