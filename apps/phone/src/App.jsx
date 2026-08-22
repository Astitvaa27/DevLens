  import { useState, useRef } from 'react'
  import './App.css'
  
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
  const [copiedBugId, setCopiedBugId] = useState(null)
  const [cameraOpen, setCameraOpen] = useState(false)
const [isRecording, setIsRecording] = useState(false)
const [recordedVideo, setRecordedVideo] = useState(null)
const [recordedVideoBlob, setRecordedVideoBlob] = useState(null)
const [bugExplanation, setBugExplanation] = useState(null)
const [explainLoading, setExplainLoading] = useState(false)
const [connectedProject, setConnectedProject] = useState(null)
const [standaloneMode, setStandaloneMode] = useState(false)


const videoRef = useRef(null)
const mediaRecorderRef = useRef(null)
const recordedChunksRef = useRef([])
const streamRef = useRef(null)
const videoUploadRef = useRef(null)

async function openCamera() {
  try {
    setError('')
    setRecordedVideo(null)
    setRecordedVideoBlob(null)

    setCameraOpen(true)

    const stream = await navigator.mediaDevices.getUserMedia({
      video: true,
      audio: false,
    })

    streamRef.current = stream

    // Wait for the video element to appear
    setTimeout(() => {
      if (videoRef.current) {
        videoRef.current.srcObject = stream
        videoRef.current.play()
      }
    }, 100)

  } catch (error) {
    console.error('Camera error:', error)

    setCameraOpen(false)

    alert(
      'Unable to access camera. Please allow camera permission.'
    )
  }
}

function startRecording() {
  if (!streamRef.current) {
    alert('Camera is not ready yet.')
    return
  }

  recordedChunksRef.current = []

  const mediaRecorder = new MediaRecorder(
    streamRef.current,
    {
      mimeType: 'video/webm',
    }
  )

  mediaRecorderRef.current = mediaRecorder

  mediaRecorder.ondataavailable = (event) => {
    if (event.data.size > 0) {
      recordedChunksRef.current.push(event.data)
    }
  }

  mediaRecorder.onstop = () => {
    const blob = new Blob(
      recordedChunksRef.current,
      {
        type: 'video/webm',
      }
    )

    const videoURL = URL.createObjectURL(blob)

    setRecordedVideoBlob(blob)
    setRecordedVideo(videoURL)

    setIsRecording(false)
  }

  mediaRecorder.start()

  setIsRecording(true)
}

function stopRecording() {
  if (
    mediaRecorderRef.current &&
    mediaRecorderRef.current.state !== 'inactive'
  ) {
    mediaRecorderRef.current.stop()
  }
}

function closeCamera() {
  if (streamRef.current) {
    streamRef.current
      .getTracks()
      .forEach((track) => track.stop())

    streamRef.current = null
  }

  setCameraOpen(false)
  setIsRecording(false)
  setRecordedVideo(null)
  setRecordedVideoBlob(null)
}
    async function scanBug() {
  // If no laptop project is connected,
  // switch to standalone/video mode
  if (!connectedProject) {
  setError('')
  setResult(null)

  setStandaloneMode(true)

  // Reset any previous video
  setRecordedVideo(null)
  setRecordedVideoBlob(null)

  // Open the existing video recorder
  setCameraOpen(true)

  return
}

  setLoading(true)
  setResult(null)
  setError('')

  try {
    // 1. Get the REAL runtime error
    // captured from the connected project
    const runtimeResponse = await fetch(
      `${AGENT_URL}/api/runtime-error`
    )

    if (!runtimeResponse.ok) {
      throw new Error(
        'No runtime error has been captured yet. Run your project, reproduce the bug, then click SCAN BUG.'
      )
    }

    const runtimeData =
      await runtimeResponse.json()

    const runtimeError =
      runtimeData.error

    const runtimeErrorText = [
      runtimeError.message,
      runtimeError.stack,
    ]
      .filter(Boolean)
      .join('\n')

    // 2. Investigate the connected project
    const investigationResponse = await fetch(
      `${AGENT_URL}/api/investigate`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          rootDirectory:
            connectedProject.path,

          errorMessage:
            runtimeErrorText,

          userExplanation:
            'The application crashed during runtime.',
        }),
      }
    )

    if (!investigationResponse.ok) {
      throw new Error(
        'Project investigation failed'
      )
    }

    const investigation =
      await investigationResponse.json()

    // 3. Send runtime error + project
    // investigation to Gemini
    const analysisResponse = await fetch(
      `${AGENT_URL}/api/analyze`,
      {
        method: 'POST',
        headers: {
          'Content-Type':
            'application/json',
        },
        body: JSON.stringify({
          errorMessage:
            runtimeErrorText,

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

      title:
        analysis.analysis.rootCause,

      rootCause:
        analysis.analysis.rootCause,

      explanation:
        analysis.analysis.explanation,

      suggestedFix:
        analysis.analysis.suggestedFix,

      confidence:
        analysis.analysis.confidence,

      file:
        analysis.analysis.file,

      line:
        analysis.analysis.line,

      crashLocation:
        analysis.crashLocation,

      timestamp:
        new Date().toISOString(),

      status: 'detected',

      oldCode:
        analysis.analysis.oldCode,

      newCode:
        analysis.analysis.newCode,
    }

    setResult(bug)

    setSavedBugs(prev => {
      const updated = [
        bug,
        ...prev,
      ]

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
    rootDirectory: connectedProject.path,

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
  const bugStats = {
    total: savedBugs.length,
    detected: savedBugs.filter(
      (bug) => !bug.status || bug.status === 'detected'
    ).length,
    fixed: savedBugs.filter(
      (bug) => bug.status === 'fixed'
    ).length,
    rolledBack: savedBugs.filter(
      (bug) => bug.status === 'rolled_back'
    ).length,
  }
  const filteredBugs = savedBugs.filter((bug) => {
    const search = historySearch.toLowerCase().trim()

    return (
      bug.title?.toLowerCase().includes(search) ||
      bug.rootCause?.toLowerCase().includes(search) ||
      bug.file?.toLowerCase().includes(search) ||
      bug.explanation?.toLowerCase().includes(search) ||
      bug.suggestedFix?.toLowerCase().includes(search)
    )
  })
  async function confirmFix() {
  if (!fixPreview) return

  setFixLoading(true)

  try {
    const response = await fetch(
      `${AGENT_URL}/api/apply-fix`,
      {
        method: 'POST',

        headers: {
          'Content-Type':
            'application/json',
        },

        body: JSON.stringify({
  rootDirectory: connectedProject.path,

  file: result.file,
  line: result.line,
  oldCode: result.oldCode,
  newCode: result.newCode,
}),
      }
    )

    const data =
      await response.json()

    if (!response.ok) {
      throw new Error(
        data.error ||
          'Could not apply fix'
      )
    }

    alert(
      'Fix applied successfully!'
    )

    setFixPreview(null)

  } catch (err) {
    console.error(err)

    setError(err.message)
  } finally {
    setFixLoading(false)
  }
}

async function rollbackFix() {
  if (!result) return

  setFixLoading(true)

  try {
    const response = await fetch(
      `${AGENT_URL}/api/rollback-fix`,
      {
        method: 'POST',

        headers: {
          'Content-Type':
            'application/json',
        },

        body: JSON.stringify({
          rootDirectory: connectedProject.path,

          file: result.file,
        }),
      }
    )

    const data =
      await response.json()

    if (!response.ok) {
      throw new Error(
        data.error ||
          'Rollback failed'
      )
    }

    alert(
      'Fix rolled back successfully!'
    )

    setFixPreview(null)

  } catch (err) {
    console.error(err)

    alert(
      `Rollback failed: ${err.message}`
    )
  } finally {
    setFixLoading(false)
  }
}
  async function analyzeVideo() {
  if (!recordedVideoBlob) {
    alert('Please record a video first.')
    return
  }

  setLoading(true)
  setError('')
  setResult(null)

  try {
    const formData = new FormData()

    formData.append(
      'video',
      recordedVideoBlob,
      'devlens-recording.webm'
    )

    const response = await fetch(
      `${AGENT_URL}/api/analyze-video`,
      {
        method: 'POST',
        body: formData,
      }
    )

    const data = await response.json()

    if (!response.ok) {
      throw new Error(
        data.error || 'Video analysis failed'
      )
    }

    console.log('AI Video Analysis:', data)

setResult(data.diagnosis)

  } catch (err) {
    console.error(err)
    setError(err.message)
  } finally {
    setLoading(false)
  }
}

async function explainBug() {
  if (!result) {
    alert('Please scan a bug first.')
    return
  }

  setExplainLoading(true)
  setError('')
  setBugExplanation(null)

  try {
    const response = await fetch(
      `${AGENT_URL}/api/explain-bug`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          rootCause: result.rootCause,
          explanation: result.explanation,
          suggestedFix: result.suggestedFix,
          file: result.file,
          line: result.line,
        }),
      }
    )

    const data = await response.json()

    if (!response.ok) {
      throw new Error(
        data.error || 'Could not explain the bug'
      )
    }

    setBugExplanation(data.explanation)

  } catch (err) {
    console.error(err)
    setError(err.message)
  } finally {
    setExplainLoading(false)
  }
}

async function connectProject() {
  const projectPath = window.prompt(
    'Enter the full path of your project folder:'
  )

  if (!projectPath) return

  try {
    setError('')

    const response = await fetch(
      `${AGENT_URL}/api/connect-project`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          projectPath,
        }),
      }
    )

    const data = await response.json()

    if (!response.ok) {
      throw new Error(
        data.error || 'Could not connect project'
      )
    }

    setConnectedProject(data.project)

    alert(
      `✅ Connected to project: ${data.project.name}`
    )

  } catch (err) {
    console.error(err)
    setError(err.message)
  }
}

async function handleRollbackFix() {
  if (!connectedProject || !lastFixedFile) {
    alert('No fix available to roll back.')
    return
  }

  const confirmed = window.confirm(
    'Are you sure you want to roll back this fix?'
  )

  if (!confirmed) return

  try {
    setRollbackLoading(true)

    const response = await fetch(
      `${AGENT_URL}/api/rollback-fix`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          rootDirectory: connectedProject.path,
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

    setSavedBugs((prev) => {
      const updated = prev.map((bug) =>
        bug.id === result?.id
          ? {
              ...bug,
              status: 'rolled_back',
            }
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
    setLastFixedFile(null)

  } catch (error) {
    console.error(error)

    alert(
      `Rollback failed: ${error.message}`
    )

  } finally {
    setRollbackLoading(false)
  }
}

    return (
      <main className="app">
        <div className="logo">⌁</div>

        <h1>DEVLENS</h1>

        <p className="subtitle">
          Your AI debugging lens
        </p>

        {connectedProject ? (
  <>
    <button
      className="action-button"
      onClick={connectProject}
    >
      🔄 SWITCH PROJECT
    </button>

    <button
      className="action-button"
      onClick={() => {
        setConnectedProject(null)

        alert(
          'Project disconnected. DevLens is now in Standalone Mode.'
        )
      }}
    >
      🔌 DISCONNECT
    </button>
  </>
) : (
  <button
    className="action-button"
    onClick={connectProject}
  >
    📁 CONNECT PROJECT
  </button>
)}

        <button
  className="action-button"
  onClick={() => {
    openCamera()
  }}
  disabled={loading || cameraOpen}
>
  📷 SCAN BUG
</button>

        <button
  className="action-button"
  onClick={explainBug}
  disabled={!result || explainLoading}
>
  {explainLoading
    ? '🔄 EXPLAINING...'
    : '🎙️ EXPLAIN BUG'}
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
                    }, 5000)
                  }}
                >
                  {copied ? '✅ COPIED!' : '📋 COPY FIX'}
                </button>
              </div>

              <pre>{result.suggestedFix}</pre>
              {connectedProject ? (
  <button
    className="apply-fix-button"
    onClick={previewFix}
    disabled={
      fixLoading ||
      !result.file ||
      !result.line ||
      !result.oldCode ||
      !result.newCode
    }
  >
    {fixLoading
      ? '🔄 PREPARING FIX...'
      : '🔧 APPLY FIX'}
  </button>
) : (
  <div className="standalone-fix-box">
    <p>
      📱 <strong>Standalone Mode</strong>
    </p>

    <p>
      Connect a project on your laptop to let DevLens
      preview and apply this fix automatically.
    </p>

    <button
      className="copy-button"
      onClick={async () => {
        const fixCode =
          `REPLACE:\n${result.oldCode}\n\nWITH:\n${result.newCode}`

        await navigator.clipboard.writeText(fixCode)

        setCopied(true)

        setTimeout(() => {
          setCopied(false)
        }, 3000)
      }}
    >
      {copied
        ? '✅ FIX COPIED!'
        : '📋 COPY CODE FIX'}
    </button>
  </div>
)}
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
              rootDirectory: connectedProject.path,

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

        {bugExplanation && (
  <section className="explanation-card">
    <div className="explanation-header">
      🎙️ BUG EXPLAINED
    </div>

    <div className="explanation-section">
      <h3>🤔 WHAT HAPPENED?</h3>
      <p>{bugExplanation.whatHappened}</p>
    </div>

    <div className="explanation-section">
      <h3>🔍 WHY DID IT HAPPEN?</h3>
      <p>{bugExplanation.whyItHappened}</p>
    </div>

    <div className="explanation-section">
      <h3>🔧 HOW DOES THE FIX WORK?</h3>
      <p>{bugExplanation.howToFixIt}</p>
    </div>

    <div className="explanation-section analogy-section">
      <h3>💡 SIMPLE ANALOGY</h3>
      <p>{bugExplanation.analogy}</p>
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
            <div
  className="history-header"
  id="bugs-history"
>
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
  <div className="bug-stats">
    <div className="bug-stat-card">
      <span className="bug-stat-number">
        {bugStats.total}
      </span>
      <span className="bug-stat-label">
        Total
      </span>
    </div>

    <div className="bug-stat-card detected-stat">
      <span className="bug-stat-number">
        {bugStats.detected}
      </span>
      <span className="bug-stat-label">
        Detected
      </span>
    </div>

    <div className="bug-stat-card fixed-stat">
      <span className="bug-stat-number">
        {bugStats.fixed}
      </span>
      <span className="bug-stat-label">
        Fixed
      </span>
    </div>

    <div className="bug-stat-card rolled-stat">
      <span className="bug-stat-number">
        {bugStats.rolledBack}
      </span>
      <span className="bug-stat-label">
        Rolled Back
      </span>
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

      setCopiedBugId(bug.id)

      setTimeout(() => {
        setCopiedBugId(null)
      }, 5000)
    }}
  >
    {copiedBugId === bug.id
      ? '✅ COPIED!'
      : '📋 COPY FIX'}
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

        {connectedProject ? (
  <div className="connection-status connected">
    🟢 CONNECTED: {connectedProject.name}
  </div>
) : (
  <div className="connection-status standalone">
    📱 STANDALONE MODE — ANALYZE & GET FIX
  </div>
)}  
        {cameraOpen && (
  <div className="camera-modal">
    <div className="camera-container">

      <div className="camera-header">
        <h2>📷 SCAN BUG</h2>

        <button
          className="camera-close-button"
          onClick={closeCamera}
        >
          ✕
        </button>
      </div>

      {!recordedVideo ? (
  <>
    {/* LIVE CAMERA */}
    <video
      ref={videoRef}
      autoPlay
      playsInline
      muted
      className="camera-preview"
    />

    <p className="camera-instruction">
      Show the error and relevant code.
      Record for up to 20-50 seconds.
    </p>

    {!isRecording ? (
  <button
    className="record-button"
    onClick={startRecording}
  >
    🔴 START RECORDING
  </button>
) : (
  <button
    className="stop-record-button"
    onClick={stopRecording}
  >
    ⏹ STOP RECORDING
  </button>
)}

{/* UPLOAD VIDEO - PASTE HERE */}
<button
  className="upload-video-button"
  onClick={() => videoUploadRef.current?.click()}
  disabled={isRecording}
>
  📁 UPLOAD VIDEO
</button>

<input
  ref={videoUploadRef}
  type="file"
  accept="video/*"
  hidden
  onChange={(event) => {
    const file = event.target.files?.[0]

    if (!file) return

    const videoURL = URL.createObjectURL(file)

    setRecordedVideoBlob(file)
    setRecordedVideo(videoURL)
  }}
/>

</>
) : (
  <>
    {/* RECORDED VIDEO */}
    <video
      key={recordedVideo}
      src={recordedVideo}
      controls
      autoPlay
      playsInline
      className="camera-preview"
    />

    <p className="camera-instruction">
      Video captured successfully. Ready for AI analysis.
    </p>

    <button
      className="analyze-video-button"
      onClick={analyzeVideo}
      disabled={loading}
    >
      {loading
        ? '🔄 ANALYZING VIDEO...'
        : '✨ ANALYZE VIDEO'}
    </button>

    <button
      className="record-button"
      onClick={() => {
        setRecordedVideo(null)
        setRecordedVideoBlob(null)

        setTimeout(() => {
          if (videoRef.current && streamRef.current) {
            videoRef.current.srcObject = streamRef.current
          }
        }, 100)
      }}
    >
      🔄 RECORD AGAIN
    </button>
    
    
  </>
)}

    </div>
  </div>
)}
      </main>
    )
  }

  export default App