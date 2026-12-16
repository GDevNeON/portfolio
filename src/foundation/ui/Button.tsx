import { useId, type ComponentPropsWithRef, type ReactNode } from 'react'
import { Icon, type IconName } from './Icon'

type ControlProps = {
  icon?: IconName
  hint?: string
  disabledReason?: string
  children: ReactNode
}
type Variant = 'primary' | 'secondary'

export type ButtonProps = ComponentPropsWithRef<'button'> & ControlProps & { variant?: Variant }
export type ButtonLinkProps = ComponentPropsWithRef<'a'> & ControlProps & {
  href: string
  variant?: Variant | 'text'
}

function isDisabled(value: ButtonProps['aria-disabled']) {
  return value === true || value === 'true'
}

// Keep notes out of the accessible name. A native disabled button cannot
// receive focus, so its explanation must also be legible beside the action.
function useNote(disabled: boolean, hint?: string, reason?: string, describedBy?: string) {
  const id = useId()
  const disabledText = disabled && reason
  const text = disabledText || hint
  return {
    description: [describedBy, text && id].filter(Boolean).join(' ') || undefined,
    note: text && <span id={id} className={disabledText ? 'controlReason' : 'controlHint'}>{text}</span>,
  }
}

export function Button({ icon, children, variant = 'secondary', type = 'button',
  className, hint, disabledReason, onClick, ...props }: ButtonProps) {
  const disabled = props.disabled || isDisabled(props['aria-disabled'])
  const { note, description } = useNote(disabled, hint, disabledReason, props['aria-describedby'])
  const action = <button {...props} className={className ? 'uiButton ' + className : 'uiButton'}
    type={type} data-variant={variant} aria-describedby={description}
    onClick={disabled ? event => event.preventDefault() : onClick}>
    {icon && <Icon icon={icon} />}{children}
  </button>
  return hint || disabledReason ? <span className="uiControl">{action}{note}</span> : action
}

export function ButtonLink({ href, icon, children, variant = 'secondary',
  className, hint, disabledReason, onClick, ...props }: ButtonLinkProps) {
  const disabled = isDisabled(props['aria-disabled'])
  const { note, description } = useNote(disabled, hint, disabledReason, props['aria-describedby'])
  const action = <a {...props} className={className ? 'uiButton ' + className : 'uiButton'}
    href={disabled ? undefined : href} role={disabled ? 'link' : props.role}
    data-variant={variant} aria-describedby={description}
    onClick={disabled ? event => event.preventDefault() : onClick}>
    {icon && <Icon icon={icon} />}{children}
  </a>
  return hint || disabledReason ? <span className="uiControl">{action}{note}</span> : action
}
