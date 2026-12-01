/** The corner arrow that marks a card as a link (info cards have none). */
export function CardArrow() {
  return (
    <svg className="card-link__arrow" width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
      <path d="M5 11 11 5M6 5h5v5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}
