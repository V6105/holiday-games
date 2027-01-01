import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'
import { createPortal } from 'react-dom'
import { Check, ChevronDown, type LucideIcon } from 'lucide-react'
import './game-picker.css'

type Option<T> = { value: T; label: string; detail?: string; icon?: LucideIcon; disabled?: boolean }
const MAX_MENU_HEIGHT = 400

export default function GamePicker<T extends string | number>({ label, accessibleLabel, icon: LabelIcon, choices, value, onChange, disabled = false, hideLabel = false }: {
  label: string
  accessibleLabel?: string
  icon?: LucideIcon
  choices: readonly Option<T>[]
  value: T
  onChange: (value: T) => void
  disabled?: boolean
  hideLabel?: boolean
}) {
  const id = useId()
  const root = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const options = useRef<HTMLUListElement>(null)
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const [placement, setPlacement] = useState({ above: false, edge: 0, left: 0, width: 0, height: 208 })
  const selected = choices.findIndex(option => option.value === value)
  const enabled = choices.flatMap((choice, index) => choice.disabled ? [] : [index])
  const expanded = open && !disabled && enabled.length > 0
  const selectedChoice = choices[selected]
  const SelectedIcon = selectedChoice?.icon

  useLayoutEffect(() => {
    if (!expanded) return
    function reposition() {
      const anchor = root.current
      if (!anchor) return
      const rect = anchor.getBoundingClientRect()
      const container = anchor.closest('main')?.getBoundingClientRect()
      if (rect.bottom < (container?.top ?? 0) || rect.top > (container?.bottom ?? window.innerHeight)) {
        setOpen(false)
        return
      }
      const above = rect.top - (container?.top ?? 0) - 10
      const below = (container?.bottom ?? window.innerHeight) - rect.bottom - 10
      const desiredHeight = Math.min(MAX_MENU_HEIGHT, options.current?.scrollHeight || 208)
      const flip = below < desiredHeight && above > below
      const height = Math.max(0, Math.min(MAX_MENU_HEIGHT, flip ? above : below))
      const edge = flip ? window.innerHeight - rect.top + 6 : rect.bottom + 6
      const width = Math.min(Math.max(rect.width, 144), window.innerWidth - 16)
      const left = Math.max(8, Math.min(rect.left, window.innerWidth - width - 8))
      setPlacement(previous => previous.above === flip && previous.height === height && previous.edge === edge &&
        previous.width === width && previous.left === left ? previous : { above: flip, height, edge, left, width })
    }
    function closeOutside(event: PointerEvent) {
      const target = event.target as Node
      if (!root.current?.contains(target) && !options.current?.contains(target)) setOpen(false)
    }
    reposition()
    window.addEventListener('resize', reposition)
    window.addEventListener('scroll', reposition, true)
    document.addEventListener('pointerdown', closeOutside)
    return () => {
      window.removeEventListener('resize', reposition)
      window.removeEventListener('scroll', reposition, true)
      document.removeEventListener('pointerdown', closeOutside)
    }
  }, [expanded])

  useEffect(() => {
    const list = options.current
    const item = list?.children[active] as HTMLElement | undefined
    if (!expanded || !list || !item) return
    const parent = list.getBoundingClientRect()
    const row = item.getBoundingClientRect()
    if (row.top < parent.top) list.scrollTop += row.top - parent.top - 4
    else if (row.bottom > parent.bottom) list.scrollTop += row.bottom - parent.bottom + 4
  }, [active, expanded, placement])

  function choose(index: number) {
    const choice = choices[index]
    if (!choice || choice.disabled) return
    setOpen(false)
    trigger.current?.focus({ preventScroll: true })
    if (choice.value !== value) onChange(choice.value)
  }

  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    const { key } = event
    if (key === 'Escape' && expanded) {
      event.preventDefault()
      event.stopPropagation()
      setOpen(false)
    } else if (key === 'ArrowDown' || key === 'ArrowUp' || key === 'Home' || key === 'End') {
      event.preventDefault()
      const movement = key === 'ArrowDown' ? 1 : -1
      const next = enabled[Math.max(0, Math.min(enabled.length - 1, enabled.indexOf(active) + movement))]
      if (key === 'Home') setActive(enabled[0])
      else if (key === 'End') setActive(enabled[enabled.length - 1])
      else if (expanded) setActive(next)
      else setActive(selected >= 0 && !choices[selected].disabled ? selected : enabled[0])
      setOpen(true)
    } else if (expanded && (key === ' ' || key === 'Enter')) {
      event.preventDefault()
      choose(active)
    } else if (key.length === 1 && !event.ctrlKey && !event.altKey && !event.metaKey) {
      const match = choices.findIndex(option => !option.disabled && option.label.toLowerCase().startsWith(key.toLowerCase()))
      if (match >= 0) {
        event.preventDefault()
        setActive(match)
        setOpen(true)
      }
    }
  }

  return (
    <div ref={root} className="game-picker">
      <span id={`${id}-label`} className={hideLabel ? 'sr-only' : 'game-picker-label'}>{LabelIcon && <LabelIcon size={16} aria-hidden="true" />}{label}</span>
      <button
        ref={trigger}
        type="button"
        role="combobox"
        aria-labelledby={accessibleLabel ? undefined : `${id}-label ${id}-value`}
        aria-label={accessibleLabel ? `${accessibleLabel}: ${selectedChoice?.label ?? 'Choose'}` : undefined}
        aria-expanded={expanded}
        aria-haspopup="listbox"
        aria-controls={expanded ? `${id}-options` : undefined}
        aria-activedescendant={expanded ? `${id}-option-${active}` : undefined}
        disabled={disabled || enabled.length === 0}
        className="game-picker-trigger"
        onClick={() => { setActive(selected >= 0 && !choices[selected].disabled ? selected : enabled[0]); setOpen(!expanded) }}
        onKeyDown={onKeyDown}
        onBlur={() => setOpen(false)}
      >
        {SelectedIcon && <SelectedIcon size={17} aria-hidden="true" />}
        <span id={`${id}-value`}>{selectedChoice?.label ?? 'Choose'}</span>
        <ChevronDown size={18} aria-hidden="true" />
      </button>
      {expanded && createPortal(
        <ul
          id={`${id}-options`}
          ref={options}
          role="listbox"
          aria-labelledby={`${id}-label`}
          className="game-picker-options"
          style={{
            top: placement.above ? undefined : placement.edge,
            bottom: placement.above ? placement.edge : undefined,
            left: placement.left,
            width: placement.width,
            maxHeight: placement.height,
          }}
        >
          {choices.map(({ value: optionValue, label: optionLabel, icon: Icon, detail, disabled: optionDisabled }, index) => {
            return (
              <li
                id={`${id}-option-${index}`}
                key={optionValue}
                role="option"
                aria-selected={optionValue === value}
                aria-disabled={optionDisabled || undefined}
                data-active={index === active}
                onMouseDown={event => event.preventDefault()}
                onMouseEnter={() => { if (!optionDisabled) setActive(index) }}
                onClick={() => choose(index)}
              >
                {Icon && <Icon size={18} aria-hidden="true" />}
                <span><strong>{optionLabel}</strong>{detail && <small>{detail}</small>}</span>
                {optionValue === value && <Check size={17} aria-hidden="true" />}
              </li>
            )
          })}
        </ul>,
        document.body,
      )}
    </div>
  )
}
