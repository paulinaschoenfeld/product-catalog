import { useState } from 'react'
import { Autocomplete, CircularProgress, Stack, TextField } from '@mui/material'
import { useQuery } from '@tanstack/react-query'
import type { DictionaryValue } from '../../api/contracts'
import { fetchDictionaryValue, fetchDictionaryValues } from './api'
import { useDebouncedValue } from '../../shared/useDebouncedValue'
import { QueryError } from '../../shared/QueryError'

export function DictionaryValueFilter({ dictionaryId, valueId, onChange }: {
  dictionaryId: number; valueId?: number; onChange: (id?: number) => void
}) {
  const [input, setInput] = useState('')
  const search = useDebouncedValue(input)
  const values = useQuery({ queryKey: ['dictionary-values', dictionaryId, search],
    queryFn: ({ signal }) => fetchDictionaryValues(dictionaryId, search, signal) })
  const selected = useQuery({ queryKey: ['dictionary-value', dictionaryId, valueId],
    queryFn: ({ signal }) => fetchDictionaryValue(dictionaryId, valueId!, signal), enabled: valueId !== undefined })
  const value: DictionaryValue | null = valueId === undefined ? null
    : selected.data ?? { id: valueId, dictionaryId, value: `Value #${valueId}` }
  const options = [...(values.data?.content ?? [])]
  if (value && !options.some(option => option.id === value.id)) options.unshift(value)
  return <Stack spacing={1}>
    <Autocomplete options={options} value={value} getOptionLabel={option => option.value}
      isOptionEqualToValue={(a, b) => a.id === b.id} filterOptions={options => options}
      onInputChange={(_, text, reason) => { if (reason === 'input' || reason === 'clear') setInput(text) }}
      onChange={(_, option) => onChange(option?.id)}
      loading={values.isFetching} noOptionsText="No matching values"
      renderInput={params => <TextField {...params} size="small" label="Dictionary value"
        placeholder="Search dictionary" helperText="Searches up to 20 matching values"
        slotProps={{ ...params.slotProps, input: { ...params.slotProps.input, endAdornment: <>{values.isFetching && <CircularProgress size={16} />}{params.slotProps.input.endAdornment}</> } }} />} />
    {values.error && <QueryError error={values.error} retry={() => { void values.refetch() }} />}
    {selected.error && <QueryError error={selected.error} retry={() => { void selected.refetch() }} />}
  </Stack>
}
