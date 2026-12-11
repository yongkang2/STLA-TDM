import { useContext } from 'react'
import { ToastContext } from './toastContext.ts'

export function useToast() {
  return useContext(ToastContext)
}
