const fs = require('fs')
const path = require('path')

const IGNORED_DIRECTORIES = new Set([
  'node_modules',
  '.git',
  'dist',
  'build',
  '.next',
  'coverage'
])

const ALLOWED_EXTENSIONS = new Set([
  '.js',
  '.jsx',
  '.ts',
  '.tsx',
  '.json',
  '.css',
  '.html'
])

function getCodeContext(lines, matchIndex, radius = 3) {
  const start = Math.max(0, matchIndex - radius)
  const end = Math.min(lines.length, matchIndex + radius + 1)

  return lines.slice(start, end).map((content, index) => ({
    line: start + index + 1,
    content
  }))
}

function searchRepository(rootDirectory, query) {
  const results = []

  function walk(currentDirectory) {
    let entries

    try {
      entries = fs.readdirSync(currentDirectory, {
        withFileTypes: true
      })
    } catch (error) {
      return
    }

    for (const entry of entries) {
      const fullPath = path.join(
        currentDirectory,
        entry.name
      )

      if (
        entry.isDirectory() &&
        IGNORED_DIRECTORIES.has(entry.name)
      ) {
        continue
      }

      if (entry.isDirectory()) {
        walk(fullPath)
        continue
      }

      const extension = path.extname(entry.name)

      if (!ALLOWED_EXTENSIONS.has(extension)) {
        continue
      }

      let content

      try {
        content = fs.readFileSync(
          fullPath,
          'utf8'
        )
      } catch (error) {
        continue
      }

      const lines = content.split(/\r?\n/)

      lines.forEach((line, index) => {
        if (
          line
            .toLowerCase()
            .includes(query.toLowerCase())
        ) {
          results.push({
            file: path.relative(
              rootDirectory,
              fullPath
            ),
            line: index + 1,
            content: line.trim(),
            context: getCodeContext(
              lines,
              index,
              3
            )
          })
        }
      })
    }
  }

  walk(rootDirectory)

  return results
}

module.exports = {
  searchRepository
}