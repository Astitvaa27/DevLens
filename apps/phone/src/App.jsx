import { useState } from 'react'

const AGENT_URL = 'http://localhost:4000'

function App() {
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState(null)
  const [error, setError] = useState('')
  const [copied, setCopied] = useState(false)
  const [savedBugs, setSavedBugs] = useState(() => {
  const saved = localStorage.getItem('devlens-bugs')
  return saved ? JSON.parse(saved) : []
})
  const [fixPreview, setFixPreview] = useState(null)
const [fixLoading, setFixLoading] = useState(false)
const [rollbackLoading, setRollbackLoading] = useState(false)
const [fixApplied, setFixApplied] = useState(false)
const [lastFixedFile, setLastFixedFile] = useState(null)
const [historySearch, setHistorySearch] = useState('')

  async function scanBug() {
    setLoading(true)
    setResult(null)
    setError('')

    try {
      // 1. Get the REAL runtime error captured by DevLens
      const runtimeResponse = await fetch(
        `${AGENT_URL}/api/runtime-error`
      )

      if (!runtimeResponse.ok) {
        throw new Error(
          'No runtime error has been captured yet'
        )
      }

      const runtimeData =
        await runtimeResponse.json()

      const runtimeError = runtimeData.error

      const runtimeErrorText = [
        runtimeError.message,
        runtimeError.stack,
      ].filter(Boolean).join('\n')

      // 2. Investigate the repository using the REAL error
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

            errorMessage: runtimeErrorText,

            userExplanation:
              'The application crashed during runtime.',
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

      // 3. Send REAL error + investigation to Gemini
      const analysisResponse = await fetch(
        `${AGENT_URL}/api/analyze`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            errorMessage: runtimeErrorText,

            userExplanation:
              'The application crashed during runtime.',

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

      const bug = {
  id: Date.now(),
  title: analysis.analysis.rootCause,
  rootCause: analysis.analysis.rootCause,
  explanation: analysis.analysis.explanation,
  suggestedFix: analysis.analysis.suggestedFix,
  confidence: analysis.analysis.confidence,
  file: analysis.analysis.file,
  line: analysis.analysis.line,
  crashLocation: analysis.crashLocation,
  timestamp: new Date().toISOString(),
  status: 'detected',
  oldCode: analysis.analysis.oldCode,
newCode: analysis.analysis.newCode,

}

setResult(bug)


setSavedBugs(prev => {
  const updated = [bug, ...prev]

  localStorage.setItem(
    'devlens-bugs',
    JSON.stringify(updated)
  )

  return updated
})

      
    } catch (err) {
      console.error(err)
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  async function handleRollbackFix() {
  

  const confirmed = window.confirm(
    'Are you sure you want to roll back this fix?'
  )

  if (!confirmed) {
    return
  }

  try {
    setRollbackLoading(true)

    const response = await fetch(
      'http://localhost:4000/api/rollback-fix',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
  rootDirectory:
    'C:\\Users\\Astitva\\DevLens\\apps\\demo-app',
  file: lastFixedFile,
}),
      }
    )

    const data = await response.json()

    if (!response.ok) {
      throw new Error(
        data.error || 'Rollback failed'
      )
    }

    alert('↩️ Fix rolled back successfully!')
    setSavedBugs(prev => {
  const updated = prev.map(bug =>
    bug.id === result.id
      ? { ...bug, status: 'rolled_back' }
      : bug
  )

  localStorage.setItem(
    'devlens-bugs',
    JSON.stringify(updated)
  )

  return updated
})
    setFixPreview(null)
    setFixApplied(false)

  } catch (error) {
    console.error(error)

    alert(
      `Rollback failed: ${error.message}`
    )
  } finally {
    setRollbackLoading(false)
  }
}

  async function previewFix() {
  if (!result) return

  setFixLoading(true)
  setFixPreview(null)

  try {
    const response = await fetch(
      `${AGENT_URL}/api/preview-fix`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
  rootDirectory:
    'C:\\Users\\Astitva\\DevLens\\apps\\demo-app',

  file: result.file,
  line: result.line,
  oldCode: result.oldCode,
  newCode: result.newCode,
  suggestedFix: result.suggestedFix,
}),
      }
    )

    const data = await response.json()

    if (!response.ok) {
      throw new Error(
        data.error || 'Could not prepare fix'
      )
    }

    setFixPreview(data)
  } catch (err) {
    console.error(err)
    setError(err.message)
  } finally {
    setFixLoading(false)
  }
}
const filteredBugs = savedBugs.filter((bug) => {
  const search = historySearch.toLowerCase()

  return (
    bug.errorMessage?.toLowerCase().includes(search) ||
    bug.file?.toLowerCase().includes(search) ||
    bug.explanation?.toLowerCase().includes(search)
  )
})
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
        className="action-button"
        onClick={() => {
          document
            .getElementById('bugs-history')
            ?.scrollIntoView({ behavior: 'smooth' })
        }}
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
            <div className="fix-header">
              <h3>SUGGESTED FIX</h3>

              <button
                className="copy-button"
                onClick={async () => {
                  await navigator.clipboard.writeText(result.suggestedFix)
                  setCopied(true)

                  setTimeout(() => {
                    setCopied(false)
                  }, 2000)
                }}
              >
                {copied ? '✅ COPIED!' : '📋 COPY FIX'}
              </button>
            </div>

            <pre>{result.suggestedFix}</pre>
            <button
  className="apply-fix-button"
  onClick={previewFix}
  disabled={fixLoading}
>
  {fixLoading
    ? '🔄 PREPARING FIX...'
    : '🔧 APPLY FIX'}
</button>
{fixPreview && (
  <div className="fix-preview">
    <h3>🔧 FIX PREVIEW</h3>

    <p>
      DevLens is ready to modify:
    </p>

    <strong>{fixPreview.file}</strong>

    <p>
      Line {fixPreview.line}
    </p>

    <div className="code-change-preview">
  <p><strong>REPLACE:</strong></p>
  <pre>{fixPreview.oldCode}</pre>

  <p><strong>WITH:</strong></p>
  <pre>{fixPreview.newCode}</pre>
</div>

    <div className="fix-actions">
      <button
        className="cancel-fix-button"
        onClick={() => setFixPreview(null)}
      >
        CANCEL
      </button>
      <button
  onClick={handleRollbackFix}
  disabled={rollbackLoading}
>
  {rollbackLoading
    ? 'ROLLING BACK...'
    : '↩️ ROLLBACK FIX'}
</button>

      <button
  className="confirm-fix-button"
  onClick={async () => {
    try {
      setFixLoading(true)

      const response = await fetch(
        `${AGENT_URL}/api/apply-fix`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            rootDirectory:
              'C:\\Users\\Astitva\\DevLens\\apps\\demo-app',

            file: result.file,
            line: result.line,
            oldCode: result.oldCode,
            newCode: result.newCode,
            suggestedFix: result.suggestedFix,
          }),
        }
      )

      const data = await response.json()

      if (!response.ok) {
        throw new Error(
          data.error || 'Could not apply fix'
        )
      }

      alert(
  `✅ Fix applied successfully!\n\n${data.file}\nBackup created.`
)

setLastFixedFile(data.file)
setFixApplied(true)
setSavedBugs(prev => {
  const updated = prev.map(bug =>
    bug.id === result.id
      ? { ...bug, status: 'fixed' }
      : bug
  )

  localStorage.setItem(
    'devlens-bugs',
    JSON.stringify(updated)
  )

  return updated
})
setFixPreview(null)

    } catch (err) {
      console.error(err)
      setError(err.message)
    } finally {
      setFixLoading(false)
    }
  }}
  disabled={fixLoading}
>
  {fixLoading
    ? '🔄 APPLYING...'
    : '✅ CONFIRM FIX'}
</button>
    </div>
  </div>
)}
{fixApplied && result && (
  <button
    className="rollback-fix-button"
    onClick={handleRollbackFix}
    disabled={rollbackLoading}
  >
    {rollbackLoading
      ? '🔄 ROLLING BACK...'
      : '↩️ ROLLBACK LAST FIX'}
  </button>
)}
          </div>

          <div className="location">
            <div>
              <strong>📍 CRASH LOCATION</strong>
              <div>
                {result.crashLocation?.file || 'Not detected'}
              </div>
            </div>

            <div>
              {result.crashLocation?.line
                ? `Line ${result.crashLocation.line}`
                : 'Line not detected'}
              {result.crashLocation?.column
                ? ` : Column ${result.crashLocation.column}`
                : ''}
            </div>
          </div>

          <div className="location">
            <div>
              <strong>🔍 ROOT CAUSE LOCATION</strong>
              <div>{result.file}</div>
            </div>

            <div>
              Line {result.line}
            </div>
          </div>
        </section>
      )}

      {savedBugs.length > 0 && (
        <section id="bugs-history" className="bugs-history">
          <input
  type="text"
  className="history-search"
  placeholder="🔍 Search bugs by error or file..."
  value={historySearch}
  onChange={(event) =>
    setHistorySearch(event.target.value)
  }
/>
          <div className="history-header">
  <h2>MY BUGS</h2>

  <div className="history-actions">
    <span>{savedBugs.length} saved</span>

    <button
      className="clear-history-button"
      onClick={() => {
        const confirmed = window.confirm(
          'Clear all saved bug history?'
        )

        if (!confirmed) return

        setSavedBugs([])
        localStorage.removeItem('devlens-bugs')
      }}
    >
      🗑️ CLEAR HISTORY
    </button>
  </div>
</div>

          {filteredBugs.map((bug, index) => (
            <div className="bug-history-card" key={index}>
              <div className="bug-history-top">
  <strong>{bug.rootCause}</strong>

  <div className="bug-status-area">
    <span className={`status-badge ${bug.status || 'detected'}`}>
      {bug.status === 'fixed'
        ? '🟢 FIXED'
        : bug.status === 'rolled_back'
        ? '🔴 ROLLED BACK'
        : '🟡 DETECTED'}
    </span>

    <span>{bug.confidence}%</span>
  </div>
</div>

              <p>{bug.explanation}</p>

              <div className="bug-history-location">
                <span>{bug.file}</span>
                <span>Line {bug.line}</span>
              </div>
                  <div className="bug-history-time">
      {new Date(bug.timestamp).toLocaleString()}
    </div>

              <button
  className="history-fix-button"
  onClick={async () => {
    await navigator.clipboard.writeText(
      bug.suggestedFix
    )
  }}
>
  📋 COPY FIX
</button>
<button
  className="history-view-button"
  onClick={() => {
    setResult(bug)

    window.scrollTo({
      top: 0,
      behavior: 'smooth'
    })
  }}
>
  🔍 VIEW DIAGNOSIS
</button>
            </div>
          ))}
        </section>
      )}

      <div className="connection">
        ✓ LAPTOP CONNECTED
      </div>
    </main>
  )
}

export default App