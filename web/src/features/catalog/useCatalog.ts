import { useContext } from 'react'
import { CatalogContext, type CatalogValue } from './catalogContext.ts'

export function useCatalog(): CatalogValue {
  const value = useContext(CatalogContext)
  if (!value) throw new Error('useCatalog must be used inside CatalogProvider')
  return value
}
