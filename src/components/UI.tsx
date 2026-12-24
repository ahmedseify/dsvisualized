import { ChevronDown, type LucideIcon } from 'lucide-react'
import type { ButtonHTMLAttributes, ReactNode, SelectHTMLAttributes } from 'react'
export function IconButton({
  label,
  icon: Icon,
  size = 18,
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { label: string; icon: LucideIcon; size?: number }) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      className={'icon-button ' + className}
      {...props}
    >
      <Icon size={size} />
    </button>
  )
}
export function Select({
  label,
  children,
  className = '',
  ...props
}: SelectHTMLAttributes<HTMLSelectElement> & { label: string; children: ReactNode }) {
  return (
    <div className={'select-wrap ' + className}>
      <select aria-label={label} {...props}>
        {children}
      </select>
      <ChevronDown size={15} />
    </div>
  )
}
export function Shortcut({ children }: { children: ReactNode }) {
  return <kbd>{children}</kbd>
}
