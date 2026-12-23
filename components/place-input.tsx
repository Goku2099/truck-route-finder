'use client'

import { useEffect, useId, useState } from 'react'
import useSWR from 'swr'
import { Loader2, MapPin } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { searchPlaces } from '@/lib/api'
import type { Place } from '@/lib/types'
import { cn } from '@/lib/utils'

type Props = {
  label: string
  placeholder: string
  value: Place | null
  onChange: (place: Place | null) => void
}

export function PlaceInput({ label, placeholder, value, onChange }: Props) {
  const id = useId()
  const listId = `${id}-list`
  const [text, setText] = useState(value?.label ?? '')
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)

  useEffect(() => {
    const timer = setTimeout(() => setQuery(text.trim()), 300)
    return () => clearTimeout(timer)
  }, [text])

  const shouldSearch = open && query.length >= 3 && query !== value?.label
  const { data: results = [], isLoading, error } = useSWR(
    shouldSearch ? ['geocode', query] : null,
    ([, q]) => searchPlaces(q),
    { keepPreviousData: true, revalidateOnFocus: false },
  )

  const select = (place: Place) => {
    onChange(place)
    setText(place.label)
    setOpen(false)
  }

  const showList = open && shouldSearch && (results.length > 0 || !isLoading)

  return (
    <div className="relative flex flex-col gap-1.5">
      <Label htmlFor={id} className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
        {label}
      </Label>
      <div className="relative">
        <MapPin className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
        <Input
          id={id}
          role="combobox"
          aria-expanded={showList}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={showList && results[active] ? `${listId}-${active}` : undefined}
          autoComplete="off"
          className="h-10 pl-8"
          placeholder={placeholder}
          value={text}
          onChange={(e) => {
            setText(e.target.value)
            setActive(0)
            setOpen(true)
            if (value) onChange(null)
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 120)}
          onKeyDown={(e) => {
            if (!showList) return
            if (e.key === 'ArrowDown') {
              e.preventDefault()
              setActive((i) => Math.min(i + 1, results.length - 1))
            } else if (e.key === 'ArrowUp') {
              e.preventDefault()
              setActive((i) => Math.max(i - 1, 0))
            } else if (e.key === 'Enter' && !e.nativeEvent.isComposing && e.keyCode !== 229 && results[active]) {
              e.preventDefault()
              select(results[active])
            } else if (e.key === 'Escape') {
              setOpen(false)
            }
          }}
        />
        {isLoading && (
          <Loader2 className="absolute right-2.5 top-1/2 size-4 -translate-y-1/2 animate-spin text-muted-foreground" aria-hidden />
        )}
      </div>
      {showList && (
        <ul
          id={listId}
          role="listbox"
          className="absolute top-full z-[1000] mt-1 w-full overflow-hidden rounded-md border bg-popover text-popover-foreground shadow-lg"
        >
          {error ? (
            <li className="px-3 py-2 text-sm text-destructive">Search unavailable. Try again.</li>
          ) : results.length === 0 ? (
            <li className="px-3 py-2 text-sm text-muted-foreground">No matches found.</li>
          ) : (
            results.map((place, i) => (
              <li
                key={`${place.lat},${place.lon},${i}`}
                id={`${listId}-${i}`}
                role="option"
                aria-selected={i === active}
                className={cn('cursor-pointer px-3 py-2 text-sm leading-snug', i === active && 'bg-accent text-accent-foreground')}
                onMouseEnter={() => setActive(i)}
                onMouseDown={(e) => {
                  e.preventDefault()
                  select(place)
                }}
              >
                {place.label}
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  )
}
