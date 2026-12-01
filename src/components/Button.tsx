import type { ButtonHTMLAttributes, ReactNode } from 'react'
import './button.css'

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'ghost'
  children: ReactNode
}

/** Press feedback is a CSS transition (scale 0.97, 140ms): cheapest tool that works. */
export function Button({ variant = 'primary', className = '', ...rest }: Props) {
  return <button type="button" className={`btn btn--${variant} ${className}`} {...rest} />
}
