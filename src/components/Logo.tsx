/**
 * The Arena Coach mark (mtgArenaCoach/app/assets/branding/logo.svg) in Lab colors:
 * steel-blue bars, the gold trend arrow and a five-color strip in the standard
 * mana shades, on a near-black badge with a brass edge. Plain shapes, no mana symbols.
 * index.html and public/favicon.svg carry copies of the same drawing.
 */
export function Logo({ size = 28, title }: { size?: number; title?: string }) {
  return (
    <svg
      data-testid="logo"
      className="logo"
      width={size}
      height={size}
      viewBox="24 24 464 464"
      role={title ? 'img' : undefined}
      aria-hidden={title ? undefined : true}
    >
      {title && <title>{title}</title>}
      <rect x="40.96" y="40.96" width="430.08" height="430.08" rx="102.14" fill="var(--logo-badge, #161a20)" stroke="#d4b06a" strokeWidth="20" />
      <g fill="#7b98b6">
        <rect x="145.79" y="317.82" width="53.76" height="61.82" rx="10.75" />
        <rect x="223.74" y="272.13" width="53.76" height="107.52" rx="10.75" />
        <rect x="301.70" y="226.43" width="53.76" height="153.22" rx="10.75" />
      </g>
      <polyline points="124.29,328.58 210.30,256.00 277.50,288.26 376.96,180.74" fill="none" stroke="#E8C27A" strokeWidth="26" strokeLinecap="round" strokeLinejoin="round" />
      <polygon points="403.84,151.17 328.58,169.98 385.02,226.43" fill="#E8C27A" />
      <rect x="98.75" y="393.09" width="56.45" height="18.82" rx="9.41" fill="#F4ECD0" />
      <rect x="163.26" y="393.09" width="56.45" height="18.82" rx="9.41" fill="#4B9FE0" />
      <rect x="227.78" y="393.09" width="56.45" height="18.82" rx="9.41" fill="#8A7B8E" />
      <rect x="292.29" y="393.09" width="56.45" height="18.82" rx="9.41" fill="#B3261E" />
      <rect x="356.80" y="393.09" width="56.45" height="18.82" rx="9.41" fill="#3FA862" />
    </svg>
  )
}
