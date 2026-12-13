import { Autocomplete, Box, Button, MenuItem, Paper, Stack, TextField, Typography } from '@mui/material'
import { useQuery } from '@tanstack/react-query'
import { fetchCategories, flattenCategories } from '../categories/api'
import { fetchDictionaryAttributes } from '../dictionaries/api'
import { DictionaryValueFilter } from '../dictionaries/DictionaryValueFilter'
import { DebouncedSearch } from '../../shared/DebouncedSearch'
import { QueryError } from '../../shared/QueryError'
import type { ListParams } from './listParams'
import type { ProductStatus } from '../../api/contracts'
import { useLocation } from 'react-router-dom'

export function ProductFilters({ state, change, clear }: {
  state: ListParams; change: (patch: Partial<ListParams>) => void; clear: () => void
}) {
  const location = useLocation()
  const categories = useQuery({ queryKey: ['categories'], queryFn: ({ signal }) => fetchCategories(signal), staleTime: 300000 })
  const attributes = useQuery({ queryKey: ['attributes', 'DICTIONARY'], queryFn: ({ signal }) => fetchDictionaryAttributes(signal), staleTime: 300000 })
  const options = flattenCategories(categories.data ?? [])
  const definition = attributes.data?.find(attribute => attribute.code === state.attributeCode)
  return <Paper variant="outlined" sx={{ p: { xs: 2, md: 3 } }}>
    <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
      <Typography variant="subtitle2">Filter catalog</Typography>
      <Button size="small" onClick={clear}>Clear filters</Button>
    </Stack>
    <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr', lg: '2fr 2fr 1fr' }, gap: 2 }}>
      <DebouncedSearch key={location.key} value={state.search} onCommit={value => change({ search: value })} />
      <Autocomplete options={options} value={options.find(option => option.id === state.categoryId) ?? null}
        getOptionLabel={option => option.label} isOptionEqualToValue={(a, b) => a.id === b.id}
        onChange={(_, option) => change({ categoryId: option?.id })} loading={categories.isFetching}
        renderInput={params => <TextField {...params} label="Category" placeholder="All categories" size="small"
          helperText="Includes all subcategories" />} />
      <TextField select label="Status" value={state.status ?? ''} size="small"
        onChange={event => change({ status: (event.target.value || undefined) as ProductStatus | undefined })}>
        <MenuItem value="">All statuses</MenuItem><MenuItem value="ACTIVE">Active</MenuItem><MenuItem value="DRAFT">Draft</MenuItem>
      </TextField>
      <Autocomplete options={attributes.data ?? []} value={definition ?? null}
        getOptionLabel={option => option.name} isOptionEqualToValue={(a, b) => a.code === b.code}
        onChange={(_, option) => change({ attributeCode: option?.code, dictionaryValueId: undefined })}
        loading={attributes.isFetching}
        renderInput={params => <TextField {...params} label="Dictionary attribute" placeholder="All attributes" size="small" />} />
      {definition?.dictionaryId ? <DictionaryValueFilter key={definition.code} dictionaryId={definition.dictionaryId}
        valueId={state.dictionaryValueId} onChange={value => change({ dictionaryValueId: value })} />
        : <TextField label="Dictionary value" placeholder="Select an attribute first" disabled size="small" />}
    </Box>
    <Stack spacing={1} sx={{ mt: categories.error || attributes.error ? 2 : 0 }}>
      {categories.error && <QueryError error={categories.error} retry={() => { void categories.refetch() }} />}
      {attributes.error && <QueryError error={attributes.error} retry={() => { void attributes.refetch() }} />}
    </Stack>
  </Paper>
}
