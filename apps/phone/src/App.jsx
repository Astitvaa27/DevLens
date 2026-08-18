import { useState } from 'react'

const AGENT_URL = 'http://localhost:4000'

function App() {
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState(null)
  const [error, setError] = useState('')

  async function scanBug() {
    setLoading(true)
    setResult(null)
    setError('')

    try {
      // 1. Ask laptop agent to investigate the known demo bug
      const investigationResponse = await fetch(
        `${AGENT_URL}/api/investigate`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            rootDirectory:
              'C:\\Users\\Astitva\\DevLens\\apps\\demo-app',

            errorMessage:
              "Cannot read properties of undefined (reading 'map')",

            userExplanation:
              'The product list should appear after login, but the application crashes.',
          }),
        }
      )

      if (!investigationResponse.ok) {
        throw new Error(
          'Laptop investigation failed'
        )
      }

      const investigation =
        await investigationResponse.json()

      // 2. Send investigation evidence to AI
      const analysisResponse = await fetch(
        `${AGENT_URL}/api/analyze`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            errorMessage:
              "Cannot read properties of undefined (reading 'map')",

            userExplanation:
              'The product list should appear after login, but the application crashes.',

            investigation,
          }),
        }
      )

      if (!analysisResponse.ok) {
        throw new Error(
          'AI analysis failed'
        )
      }

      const analysis =
        await analysisResponse.json()

      setResult(analysis.analysis)
    } catch (err) {
      console.error(err)
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <main className="app">
      <div className="logo">⌁</div>

      <h1>DEVLENS</h1>

      <p className="subtitle">
        Your AI debugging lens
      </p>

      <button
        className="action-button"
        onClick={scanBug}
        disabled={loading}
      >
        {loading ? '🔄 ANALYZING...' : '📷 SCAN BUG'}
      </button>

      <button
        className="action-button"
        disabled
      >
        🎙️ EXPLAIN BUG
      </button>

      <button
        className="action-button secondary"
        disabled
      >
        🐛 MY BUGS
      </button>

      {error && (
        <div className="error-box">
          <strong>Error</strong>
          <p>{error}</p>
        </div>
      )}

      {result && (
        <section className="result-card">
          <div className="result-header">
            <span>AI DIAGNOSIS</span>

            <span className="confidence">
              {result.confidence}% CONFIDENCE
            </span>
          </div>

          <div className="result-section">
            <h3>ROOT CAUSE</h3>
            <p>{result.rootCause}</p>
          </div>

          <div className="result-section">
            <h3>WHY IT CRASHES</h3>
            <p>{result.explanation}</p>
          </div>

          <div className="result-section">
            <h3>SUGGESTED FIX</h3>
            <pre>{result.suggestedFix}</pre>
          </div>

          <div className="location">
            <span>{result.file}</span>
            <span>Line {result.line}</span>
          </div>
        </section>
      )}

      <div className="connection">
        ✓ LAPTOP CONNECTED
      </div>
    </main>
  )
}

export default App