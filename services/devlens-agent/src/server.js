require('dotenv').config()
const express = require('express')
const cors = require('cors')
const path = require('path')

const { searchRepository } = require('./repository/search')
const { createBugReport } = require('./bugReport')
const { investigateBug } = require('./investigate')
const { analyzeBug } = require('./aiAnalyzer')

const app = express()
let latestRuntimeError = null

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
    const { errorMessage, investigation } = req.body;

    if (!errorMessage || !investigation) {
      return res.status(400).json({
        error: 'errorMessage and investigation are required'
      });
    }

    console.log('Analyzing crash...');
    console.log('Error:', errorMessage);

    // Extract file + line from a React/Vite stack trace
    const locationMatch = errorMessage.match(
      /(?:at\s+.*\()?([A-Za-z0-9_./\\-]+\.(?:jsx|tsx|js|ts)):(\d+):(\d+)\)?/
    );

    let crashLocation = null;

    if (locationMatch) {
  let filePath = locationMatch[1];

  // Remove Vite dev-server port if it appears in the path
  filePath = filePath.replace(/^\d+\//, '');

  crashLocation = {
      file: filePath,
      line: Number(locationMatch[2]),
      column: Number(locationMatch[3])
    };

    console.log('Exact crash location:', crashLocation);
  }

    const analysis = await analyzeBug({
      errorMessage,
      investigation,
      crashLocation
    });

    return res.json({
      status: 'analyzed',
      crashLocation,
      analysis
    });

  } catch (error) {
    console.error('Analysis failed:', error);

    return res.status(500).json({
      error: 'AI analysis failed',
      details: error.message
    });
  }
});

app.post('/api/runtime-error', (req, res) => {
  const {
    message,
    stack,
    componentStack,
    timestamp,
  } = req.body

  latestRuntimeError = {
    message: message || 'Unknown runtime error',
    stack: stack || '',
    componentStack: componentStack || '',
    timestamp: timestamp || new Date().toISOString(),
  }

  console.log(
    'Runtime error captured by DevLens:'
  )

  console.log(
    latestRuntimeError.message
  )

  res.json({
    status: 'captured',
    error: latestRuntimeError,
  })
})

app.get('/api/runtime-error', (req, res) => {
  if (!latestRuntimeError) {
    return res.status(404).json({
      error: 'No runtime error captured yet',
    })
  }

  res.json({
    status: 'available',
    error: latestRuntimeError,
  })
})

app.post('/api/preview-fix', (req, res) => {
  try {
    const {
      rootDirectory,
      file,
      line,
      oldCode,
      newCode,
      suggestedFix,
    } = req.body

    if (
      !rootDirectory ||
      !file ||
      !line ||
      !oldCode ||
      !newCode
    ) {
      return res.status(400).json({
        error:
          'rootDirectory, file, line, oldCode and newCode are required',
      })
    }

    const absoluteRoot = path.resolve(rootDirectory)

    const targetFile = path.resolve(
      absoluteRoot,
      file
    )

    // Security: stay inside project
    if (
      targetFile !== absoluteRoot &&
      !targetFile.startsWith(
        absoluteRoot + path.sep
      )
    ) {
      return res.status(403).json({
        error:
          'File is outside the project directory',
      })
    }

    const fs = require('fs')

    if (!fs.existsSync(targetFile)) {
      return res.status(404).json({
        error: 'Target file does not exist',
      })
    }

    const content = fs.readFileSync(
      targetFile,
      'utf8'
    )

    if (!content.includes(oldCode)) {
      return res.status(409).json({
        error:
          'Original code was not found. File may have changed.',
      })
    }

    return res.json({
      status: 'preview',
      file,
      line,
      oldCode,
      newCode,
      suggestedFix,
      message: 'Fix is ready for confirmation',
    })

  } catch (error) {
    console.error(error)

    return res.status(500).json({
      error: 'Could not prepare fix',
      details: error.message,
    })
  }
})

app.post('/api/apply-fix', (req, res) => {
  try {
    const {
      rootDirectory,
      file,
      line,
      oldCode,
      newCode,
    } = req.body

    if (
      !rootDirectory ||
      !file ||
      !line ||
      !oldCode ||
      !newCode
    ) {
      return res.status(400).json({
        error:
          'rootDirectory, file, line, oldCode and newCode are required',
      })
    }

    const absoluteRoot = path.resolve(rootDirectory)
    const targetFile = path.resolve(
      absoluteRoot,
      file
    )

    // Security: prevent modifying files outside the project
    if (
      targetFile !== absoluteRoot &&
      !targetFile.startsWith(
        absoluteRoot + path.sep
      )
    ) {
      return res.status(403).json({
        error: 'File is outside the project directory',
      })
    }

    const fs = require('fs')

    if (!fs.existsSync(targetFile)) {
      return res.status(404).json({
        error: 'Target file does not exist',
      })
    }

    const content = fs.readFileSync(
      targetFile,
      'utf8'
    )

    if (!content.includes(oldCode)) {
      return res.status(409).json({
        error:
          'Original code was not found. File may have changed.',
      })
    }

    // Create backup before modifying anything
    const backupFile = `${targetFile}.devlens-backup`

    fs.copyFileSync(
      targetFile,
      backupFile
    )

    const updatedContent = content.replace(
      oldCode,
      newCode
    )

    fs.writeFileSync(
      targetFile,
      updatedContent,
      'utf8'
    )

    console.log(
      `DevLens applied fix to ${file}`
    )

    return res.json({
      status: 'applied',
      message: 'Fix applied successfully',
      file,
      line,
      backupFile,
    })
  } catch (error) {
    console.error(error)

    return res.status(500).json({
      error: 'Could not apply fix',
      details: error.message,
    })
  }
})

app.post('/api/rollback-fix', (req, res) => {
  try {
    const {
      rootDirectory,
      file,
    } = req.body

    if (!rootDirectory || !file) {
      return res.status(400).json({
        error:
          'rootDirectory and file are required',
      })
    }

    const absoluteRoot = path.resolve(rootDirectory)

    const targetFile = path.resolve(
      absoluteRoot,
      file
    )

    // Security: prevent accessing files outside project
    if (
      targetFile !== absoluteRoot &&
      !targetFile.startsWith(
        absoluteRoot + path.sep
      )
    ) {
      return res.status(403).json({
        error:
          'File is outside the project directory',
      })
    }

    const backupFile =
      `${targetFile}.devlens-backup`

    const fs = require('fs')

    if (!fs.existsSync(backupFile)) {
      return res.status(404).json({
        error:
          'No backup found for this file',
      })
    }

    fs.copyFileSync(
      backupFile,
      targetFile
    )

    fs.unlinkSync(backupFile)

    console.log(
      `DevLens rolled back changes in ${file}`
    )

    return res.json({
      status: 'rolled_back',
      message:
        'Fix rolled back successfully',
      file,
    })
  } catch (error) {
    console.error(error)

    return res.status(500).json({
      error:
        'Could not roll back the fix',
      details: error.message,
    })
  }
})

app.listen(PORT, () => {
  console.log(
    `DevLens Agent running on http://localhost:${PORT}`
  )
})