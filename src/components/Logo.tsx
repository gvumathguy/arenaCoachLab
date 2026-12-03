import { markInner } from '../core/site/brandMark'

/**
 * The Arena Coach mark (C3, card back with a fanned card; src/core/site/brandMark.ts). Below 24 px
 * it uses the simplified 16px drawing, which stays crisp at that size. The same drawing on its
 * near-black tile in both themes.
 */
export function Logo({ size = 28, title }: { size?: number; title?: string }) {
  return (
    <svg
      data-testid="logo"
      className="logo"
      width={size}
      height={size}
      viewBox="0 0 64 64"
      role={title ? 'img' : undefined}
      aria-hidden={title ? undefined : true}
      dangerouslySetInnerHTML={{ __html: markInner(size < 24 ? 'small' : 'full', title) }}
    />
  )
}
