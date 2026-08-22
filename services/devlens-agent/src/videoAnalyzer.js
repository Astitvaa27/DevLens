const ffmpeg = require('fluent-ffmpeg')
const ffmpegPath = require('ffmpeg-static')
const fs = require('fs')
const path = require('path')
const os = require('os')

ffmpeg.setFfmpegPath(ffmpegPath)

function extractFrames(videoBuffer) {
  return new Promise((resolve, reject) => {
    const tempId = `devlens-${Date.now()}`

    const inputPath = path.join(
      os.tmpdir(),
      `${tempId}.webm`
    )

    const outputDir = path.join(
      os.tmpdir(),
      tempId
    )

    fs.mkdirSync(outputDir, {
      recursive: true,
    })

    // Save uploaded video temporarily
    fs.writeFileSync(inputPath, videoBuffer)

    const frames = []

    ffmpeg(inputPath)
      .on('end', () => {
        try {
          const files = fs
            .readdirSync(outputDir)
            .filter(file =>
              file.endsWith('.jpg')
            )
            .sort()

          for (const file of files) {
            const framePath = path.join(
              outputDir,
              file
            )

            frames.push(
              fs.readFileSync(framePath)
            )
          }

          // Clean up temporary files
          fs.rmSync(inputPath, {
            force: true,
          })

          fs.rmSync(outputDir, {
            recursive: true,
            force: true,
          })

          resolve(frames)
        } catch (error) {
          reject(error)
        }
      })

      .on('error', error => {
        console.error(
          'FFmpeg frame extraction error:',
          error
        )

        reject(error)
      })

      // Extract 6 frames distributed through video
      .screenshots({
        count: 6,
        folder: outputDir,
        filename: 'frame-%i.jpg',
        size: '1280x?',
      })
  })
}

module.exports = {
  extractFrames,
}