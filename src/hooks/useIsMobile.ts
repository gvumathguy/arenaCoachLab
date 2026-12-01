type Nav = { userAgent?: string; maxTouchPoints?: number; userAgentData?: { mobile?: boolean } }

/**
 * A phone or tablet: the browser's own mobile hint, else the device in its
 * user agent (an iPad on iPadOS says "Macintosh", so a Mac with a touch screen
 * counts too). These can't read Arena's log, so syncing happens elsewhere. Pure.
 */
export function isMobileDevice(nav: Nav | undefined = typeof navigator !== 'undefined' ? (navigator as Nav) : undefined): boolean {
  if (!nav) return false
  if (nav.userAgentData?.mobile) return true
  const ua = nav.userAgent ?? ''
  if (/Android|iPhone|iPad|iPod|Mobile|Silk|Kindle/i.test(ua)) return true
  return /Macintosh/.test(ua) && (nav.maxTouchPoints ?? 0) > 1
}

/** Read once: the device doesn't change while the page is open. */
const MOBILE = isMobileDevice()
export const useIsMobile = () => MOBILE
