require('dotenv').config()
const express = require('express')
const cors = require('cors')
const path = require('path')
const multer = require('multer')
const ffmpeg = require('fluent-ffmpeg')
const ffmpegInstaller = require('@ffmpeg-installer/ffmpeg')
const ffprobeInstaller = require('@ffprobe-installer/ffprobe')

const { searchRepository } = require('./repository/search')
const { createBugReport } = require('./bugReport')
const { investigateBug } = require('./investigate')
const {
  analyzeBug,
  analyzeVideoFrames,
  explainBug,
} = require('./aiAnalyzer')
const { extractFrames } = require('./videoAnalyzer')
ffmpeg.setFfmpegPath(ffmpegInstaller.path)
ffmpeg.setFfprobePath(ffprobeInstaller.path)


const app = express()
let latestRuntimeError = null

const PORT = 4000

const upload = multer({
  storage: multer.memoryStorage(),

  limits: {
    fileSize: 100 * 1024 * 1024,
  },
})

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

app.post('/api/explain-bug', async (req, res) => {
  try {
    const {
      rootCause,
      explanation,
      suggestedFix,
      file,
      line,
    } = req.body

    if (!rootCause || !explanation) {
      return res.status(400).json({
        error: 'Bug diagnosis is required',
      })
    }

    console.log(
      '🎙️ Explaining bug in simple language...'
    )

    const simpleExplanation = await explainBug({
      rootCause,
      explanation,
      suggestedFix,
      file,
      line,
    })

    console.log(
      '✅ Bug explanation generated'
    )

    return res.json({
      success: true,
      explanation: simpleExplanation,
    })

  } catch (error) {
    console.error(
      'Explain bug failed:',
      error
    )

    return res.status(500).json({
      error: 'Could not explain the bug',
      details: error.message,
    })
  }
})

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

    const absoluteRoot =
      path.resolve(rootDirectory)

    const targetFile = path.resolve(
      absoluteRoot,
      file
    )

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
          'Original code was not found in the file',
      })
    }

    // IMPORTANT:
    // This endpoint DOES NOT modify anything

    return res.json({
      status: 'preview',
      message: 'Fix is ready for confirmation',
      file,
      line,
      oldCode,
      newCode,
      suggestedFix,
    })
  } catch (error) {
    console.error(
      'Preview fix error:',
      error
    )

    return res.status(500).json({
      error: 'Could not prepare fix preview',
      details: error.message,
    })
  }
})

app.post('/api/connect-project', (req, res) => {
  try {
    const { projectPath } = req.body

    if (!projectPath) {
      return res.status(400).json({
        error: 'Project path is required',
      })
    }

    const fs = require('fs')

    if (!fs.existsSync(projectPath)) {
      return res.status(404).json({
        error: 'Project folder does not exist',
      })
    }

    const stats = fs.statSync(projectPath)

    if (!stats.isDirectory()) {
      return res.status(400).json({
        error: 'Selected path is not a folder',
      })
    }

    return res.json({
      success: true,
      project: {
        name: path.basename(projectPath),
        path: path.resolve(projectPath),
      },
    })

  } catch (error) {
    console.error('Project connection failed:', error)

    return res.status(500).json({
      error: 'Could not connect project',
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

// Normalize AI-detected file path
let normalizedFile = file
  .replace(/\\/g, '/')
  .replace(/^apps\/demo-app\//, '')
  .replace(/^\//, '')

const targetFile = path.resolve(
  absoluteRoot,
  normalizedFile
)

console.log('Root directory:', absoluteRoot)
console.log('AI detected file:', file)
console.log('Normalized file:', normalizedFile)
console.log('Target file:', targetFile)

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
  `DevLens applied fix to ${normalizedFile}`
)

    return res.json({
      status: 'applied',
      message: 'Fix applied successfully',
      file: normalizedFile,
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

    if (
      !rootDirectory ||
      !file
    ) {
      return res.status(400).json({
        error:
          'rootDirectory and file are required',
      })
    }

    const absoluteRoot =
      path.resolve(rootDirectory)

    const targetFile = path.resolve(
      absoluteRoot,
      file
    )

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
          'No backup file found to rollback',
      })
    }

    fs.copyFileSync(
      backupFile,
      targetFile
    )

    fs.unlinkSync(backupFile)

    console.log(
      `DevLens rolled back fix in ${file}`
    )

    return res.json({
      status: 'rolled_back',
      message:
        'Fix rolled back successfully',
      file,
    })
  } catch (error) {
    console.error(
      'Rollback error:',
      error
    )

    return res.status(500).json({
      error:
        'Could not rollback fix',
      details: error.message,
    })
  }
})

app.post(
  '/api/analyze-video',
  upload.single('video'),
  async (req, res) => {
    try {
      if (!req.file) {
        return res.status(400).json({
          error: 'No video uploaded',
        })
      }

      console.log('\n🎥 VIDEO RECEIVED BY DEVLENS')
console.log('File:', req.file.originalname)

console.log(
  'Size:',
  (req.file.size / 1024 / 1024).toFixed(2),
  'MB'
)

console.log('Type:', req.file.mimetype)

console.log('🖼️ Extracting frames...')

const frames = await extractFrames(
  req.file.buffer
)

console.log('🤖 Sending frames to Gemini AI...')

const diagnosis = await analyzeVideoFrames(frames)

console.log('✅ Gemini video analysis complete')

return res.json({
  success: true,

  video: {
    fileName: req.file.originalname,
    size: req.file.size,
    type: req.file.mimetype,
  },

  diagnosis,
})

    } catch (error) {
      console.error('Video analysis error:', error)

      return res.status(500).json({
        error: 'Video analysis failed',
        details: error.message,
      })
    }
  }
)

app.listen(PORT, () => {
  console.log(
    `DevLens Agent running on http://localhost:${PORT}`
  )
})