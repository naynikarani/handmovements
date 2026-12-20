import { Component, type ErrorInfo, type ReactNode } from 'react'

interface SceneErrorBoundaryProps {
  children: ReactNode
}

interface SceneErrorBoundaryState {
  hasError: boolean
}

export class SceneErrorBoundary extends Component<
  SceneErrorBoundaryProps,
  SceneErrorBoundaryState
> {
  state: SceneErrorBoundaryState = { hasError: false }

  static getDerivedStateFromError(): SceneErrorBoundaryState {
    return { hasError: true }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('PROJECT AURA WebGL boundary caught an error:', error, info)
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="aura-fallback">
          <h2>PROJECT AURA</h2>
          <p>
            The celestial canvas could not initialize on this device. Please
            ensure WebGL is enabled and reload the experience.
          </p>
        </div>
      )
    }
    return this.props.children
  }
}
