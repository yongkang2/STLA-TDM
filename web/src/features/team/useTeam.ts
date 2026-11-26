import { useContext } from 'react'
import { TeamContext, type TeamValue } from './teamContext.ts'

export function useTeam(): TeamValue {
  const value = useContext(TeamContext)
  if (!value) throw new Error('useTeam must be used inside TeamProvider')
  return value
}
