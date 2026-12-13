import { useEffect, useState } from 'react'
import { TextField } from '@mui/material'

export function DebouncedSearch({ value, onCommit }: { value: string; onCommit: (value: string) => void }) {
  const [draft, setDraft] = useState(value)
  useEffect(() => {
    if (draft === value) return
    const timer = setTimeout(() => onCommit(draft), 300)
    return () => clearTimeout(timer)
  }, [draft, value, onCommit])
  return <TextField label="Search products" placeholder="Product name or EAN" value={draft}
    onChange={event => setDraft(event.target.value)} fullWidth size="small" />
}
