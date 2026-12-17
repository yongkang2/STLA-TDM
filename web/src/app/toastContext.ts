import { createContext } from 'react'

export interface ToastOptions {
  key?: string
  /** An undoable action: the toast shows its button for a while and Ctrl+Z outside text fields runs the same action. */
  undo?: { label: string; run: () => void }
}

export interface ToastApi {
  dismiss: (key: string) => void
  /** Shows a short notice at the top right. It goes away by itself. */
  show: (message: string, options?: ToastOptions) => void
}

export const ToastContext = createContext<ToastApi>({ show: () => undefined, dismiss: () => undefined })
