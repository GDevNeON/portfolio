import { useId } from 'react'

export type ChoiceGroupProps<T extends string> = {
  name: string
  title: string
  options: ReadonlyArray<readonly [T, string]>
  value: T
  onSelect: (next: T) => void
  disabled?: boolean
  /** IDs of a nearby status or explanation that already exists in the DOM. */
  description?: string
  hint?: string
  disabledReason?: string
}

export function ChoiceGroup<T extends string>({
  name, title, options, value, onSelect, disabled, description, hint, disabledReason,
}: ChoiceGroupProps<T>) {
  const hintId = useId()
  const reasonId = useId()
  const reason = disabled && disabledReason
  const describedBy = [description, hint && hintId, reason && reasonId].filter(Boolean).join(' ') || undefined
  return <fieldset className="settingsGroup" disabled={disabled} aria-describedby={describedBy}>
    <legend>{title}</legend>
    {hint && <p id={hintId} className="controlHint">{hint}</p>}
    <div className="settingsPair">
      {options.map(([id, label]) =>
        <label key={id} className="settingsChoice">
          <input type="radio" name={name} value={id} checked={id === value} disabled={disabled}
            aria-describedby={describedBy} onChange={() => onSelect(id)} />
          <span lang={name === 'locale' ? id : undefined}>{label}</span>
        </label>)}
    </div>
    {reason && <p id={reasonId} className="controlReason">{reason}</p>}
  </fieldset>
}
