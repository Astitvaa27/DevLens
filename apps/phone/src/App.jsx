import { useState } from 'react'
import './App.css'

function App() {
  const [status, setStatus] = useState('')

  const checkLaptopConnection = async () => {
    setStatus('CONNECTING...')

    try {
      const response = await fetch('http://localhost:4000/api/health')

      if (!response.ok) {
        throw new Error('Agent unavailable')
      }

      const data = await response.json()

      if (data.status === 'ok') {
        setStatus('✓ LAPTOP CONNECTED')
      } else {
        setStatus('✕ AGENT ERROR')
      }
    } catch (error) {
      console.error(error)
      setStatus('✕ LAPTOP OFFLINE')
    }
  }

  return (
    <div className="app">
      <main className="home">
        <div className="brand">
          <div className="brand-icon">⌁</div>

          <h1>DEVLENS</h1>

          <p>Your AI debugging lens</p>
        </div>

        <div className="actions">
          <button
            className="action-button"
            onClick={checkLaptopConnection}
          >
            <span className="icon">📷</span>
            <span>SCAN BUG</span>
          </button>

          <button className="action-button">
            <span className="icon">🎙️</span>
            <span>EXPLAIN BUG</span>
          </button>

          <button className="action-button secondary">
            <span className="icon">🐛</span>
            <span>MY BUGS</span>
          </button>

          {status && (
            <div className="connection-status">
              {status}
            </div>
          )}
        </div>
      </main>
    </div>
  )
}

export default App