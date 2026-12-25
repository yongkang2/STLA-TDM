import { Component, type ErrorInfo, type ReactNode } from 'react'
import { Action } from './Action.tsx'
import { useI18n } from '../i18n/useI18n.ts'

interface BoundaryCopy {
  title: string
  body: string
  retry: string
  reload: string
}

interface InnerProps {
  children: ReactNode
  copy: BoundaryCopy
  resetKey?: string
  fullScreen?: boolean
}

interface InnerState {
  failed: boolean
  error?: Error
  previousResetKey?: string
}

class ErrorBoundaryInner extends Component<InnerProps, InnerState> {
  state: InnerState = { failed: false, previousResetKey: this.props.resetKey }

  static getDerivedStateFromError(error: Error): Partial<InnerState> {
    return { failed: true, error }
  }

  static getDerivedStateFromProps(props: InnerProps, state: InnerState): Partial<InnerState> | null {
    if (props.resetKey !== state.previousResetKey) {
      return { failed: false, error: undefined, previousResetKey: props.resetKey }
    }
    return null
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Unhandled UI error:', error, info.componentStack)
  }

  private handleRetry = () => {
    this.setState({ failed: false, error: undefined })
  }

  private handleReload = () => {
    window.location.reload()
  }

  render() {
    if (!this.state.failed) return this.props.children

    const { copy, fullScreen } = this.props
    return (
      <div className={fullScreen ? 'screen-center' : 'error-boundary-panel'} role="alert">
        <div className="error-boundary-card">
          <h2>{copy.title}</h2>
          <p>{copy.body}</p>
          <div className="error-boundary-actions">
            <Action intent="primary" onClick={this.handleRetry}>{copy.retry}</Action>
            <Action intent="secondary" onClick={this.handleReload}>{copy.reload}</Action>
          </div>
        </div>
      </div>
    )
  }
}

export function ErrorBoundary({ children, resetKey, fullScreen }: { children: ReactNode; resetKey?: string; fullScreen?: boolean }) {
  const { t } = useI18n()
  return (
    <ErrorBoundaryInner
      resetKey={resetKey}
      fullScreen={fullScreen}
      copy={{
        title: t('errorBoundary.title'),
        body: t('errorBoundary.body'),
        retry: t('errorBoundary.retry'),
        reload: t('errorBoundary.reload'),
      }}
    >
      {children}
    </ErrorBoundaryInner>
  )
}
