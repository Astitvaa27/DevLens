import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'
import './index.css'

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props)

    this.state = {
      hasError: false,
    }
  }

  static getDerivedStateFromError() {
    return {
      hasError: true,
    }
  }

  componentDidCatch(error, errorInfo) {
    console.error('DevLens captured runtime error:', error)

    fetch('http://localhost:4000/api/runtime-error', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        message: error?.message || 'Unknown runtime error',
        stack: error?.stack || '',
        componentStack:
          errorInfo?.componentStack || '',
        timestamp: new Date().toISOString(),
      }),
    }).catch((err) => {
      console.error(
        'Could not send error to DevLens:',
        err
      )
    })
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          style={{
            padding: '40px',
            fontFamily: 'Arial',
          }}
        >
          <h1>Demo App Crashed</h1>

          <p>
            DevLens is capturing the error...
          </p>
        </div>
      )
    }

    return this.props.children
  }
}

ReactDOM.createRoot(
  document.getElementById('root')
).render(
  <React.StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </React.StrictMode>
)