import { useCallback, useEffect } from 'react'
import { useSearchParams } from 'react-router-dom'
import { changeFilters, parseParams, serializeParams, type ListParams } from './listParams'

export function useProductListParams() {
  const [params, setParams] = useSearchParams()
  const state = parseParams(params)
  const canonical = serializeParams(state).toString()
  useEffect(() => {
    if (params.toString() !== canonical) setParams(canonical, { replace: true })
  }, [params, canonical, setParams])
  const change = useCallback((patch: Partial<ListParams>) =>
    setParams(previous => serializeParams(changeFilters(parseParams(previous), patch))), [setParams])
  return { state, canonical, change, setParams }
}
