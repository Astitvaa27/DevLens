require('dotenv').config()
const express = require('express')
const cors = require('cors')
const path = require('path')

const { searchRepository } = require('./repository/search')
const { createBugReport } = require('./bugReport')
const { investigateBug } = require('./investigate')
const { analyzeBug } = require('./aiAnalyzer')

const app = express()
const PORT = 4000

app.use(cors())
app.use(express.json())

app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    service: 'DevLens Agent',
    message: 'Laptop agent is running'
  })
})

app.post('/api/repository/search', (req, res) => {
  try {
    const { rootDirectory, query } = req.body

    if (!rootDirectory || !query) {
      return res.status(400).json({
        error: 'rootDirectory and query are required'
      })
    }

    const absoluteRoot = path.resolve(rootDirectory)

    const results = searchRepository(
      absoluteRoot,
      query
    )

    return res.json({
      query,
      rootDirectory: absoluteRoot,
      count: results.length,
      results
    })
  } catch (error) {
    console.error(error)

    return res.status(500).json({
      error: 'Repository search failed'
    })
  }
})

app.post('/api/bug-report', (req, res) => {
  try {
    const report = createBugReport(req.body)

    res.json(report)
  } catch (error) {
    console.error(error)

    res.status(500).json({
      error: 'Could not create bug report',
    })
  }
})

app.post('/api/investigate', (req, res) => {
  try {
    const {
      rootDirectory,
      errorMessage,
      userExplanation,
    } = req.body

    if (!rootDirectory || !errorMessage) {
      return res.status(400).json({
        error:
          'rootDirectory and errorMessage are required',
      })
    }

    const investigation = investigateBug({
      rootDirectory,
      errorMessage,
      userExplanation,
    })

    return res.json({
      status: 'investigated',
      ...investigation,
    })
  } catch (error) {
    console.error(error)

    return res.status(500).json({
      error: 'Investigation failed',
    })
  }
})

app.post('/api/analyze', async (req, res) => {
  try {
    const {
      errorMessage,
      userExplanation,
      investigation,
    } = req.body

    if (!errorMessage || !investigation) {
      return res.status(400).json({
        error:
          'errorMessage and investigation are required',
      })
    }

    const analysis = await analyzeBug({
      errorMessage,
      userExplanation,
      investigation,
    })

    return res.json({
      status: 'analyzed',
      analysis,
    })
  } catch (error) {
    console.error('AI analysis failed:', error)

    return res.status(500).json({
      error: 'AI analysis failed',
      details: error.message,
    })
  }
})

app.listen(PORT, () => {
  console.log(
    `DevLens Agent running on http://localhost:${PORT}`
  )
})