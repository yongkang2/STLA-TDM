import { createContext } from 'react'
import type { AccountInfo } from '../../api/session.ts'

export type AuthState =
  | { status: 'loading' }
  | { status: 'anonymous' }
  | { status: 'authenticated'; account: AccountInfo }
  | { status: 'error'; error: unknown }

export interface AuthValue {
  state: AuthState
  signIn: (username: string, password: string, remember: boolean) => Promise<void>
  signOut: () => Promise<void>
  retry: () => void
}

export const AuthContext = createContext<AuthValue | undefined>(undefined)
