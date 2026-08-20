const { GoogleGenAI } = require('@google/genai')

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
})

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

async function analyzeBug({
  errorMessage,
  userExplanation,
  investigation,
  crashLocation,
}) {
  const prompt = `
You are DevLens, an expert software debugging assistant.

Analyze the bug using ONLY the supplied repository investigation.

ERROR:
${errorMessage}

USER EXPLANATION:
${userExplanation || 'Not provided'}

RUNTIME CRASH LOCATION:
${JSON.stringify(crashLocation, null, 2)}

REPOSITORY INVESTIGATION:
${JSON.stringify(investigation, null, 2)}

Return ONLY valid JSON.

The JSON must have exactly these fields:

{
  "rootCause": "short explanation of the root cause",
  "explanation": "clear explanation of why the error happens",
  "suggestedFix": "short human-readable description of the fix",
  "confidence": 0,
  "file": "affected root cause file path",
  "line": 0,
  "crashLocation": {
    "file": "file where the runtime error occurs",
    "line": 0,
    "column": 0
  },
  "codeContext": [
    {
      "line": 0,
      "content": "exact source code line"
    }
  ],
  "oldCode": "exact existing source code to replace",
  "newCode": "exact replacement source code"
}

IMPORTANT RULES:

- confidence must be a number from 0 to 100.
- file must be the root cause file.
- line must be the line containing oldCode.
- crashLocation is the location where the application actually crashes.
- Do not confuse crashLocation with the root cause location.
- Use the supplied RUNTIME CRASH LOCATION when available.
- oldCode MUST be copied exactly from the repository investigation.
- newCode MUST contain actual executable replacement code.
- suggestedFix is ONLY a human-readable explanation.
- NEVER put a human-readable explanation inside oldCode or newCode.
- oldCode and newCode must be actual source code.

For example, if the repository contains:

const [products] = useState()

Then return:

"oldCode": "const [products] = useState()",
"newCode": "const [products] = useState([])"

NOT:

"oldCode": "Initialize products with an empty array"

and NOT:

"newCode": "Initialize products with an empty array"

- Preserve the exact syntax, spacing, and code from the repository for oldCode.
- Keep oldCode and newCode as small as possible.
- The replacement must directly fix the diagnosed issue.
- Do not invent source code not supported by the investigation.
- Do not use markdown.
- Do not wrap JSON in code fences.
`

  const models = [
    process.env.GEMINI_MODEL ||
      'models/gemini-3.6-flash',
  ]

  let lastError = null

  for (const model of models) {
    try {
      console.log(
        `Trying Gemini model: ${model}`
      )

      let response

      for (
        let attempt = 1;
        attempt <= 3;
        attempt++
      ) {
        try {
          console.log(
            `Gemini attempt ${attempt}/3 using ${model}`
          )

          response =
            await ai.models.generateContent({
              model,
              contents: prompt,
            })

          break
        } catch (error) {
          const message =
            error.message || ''

          const isTemporaryError =
            message.includes('503') ||
            message.includes('UNAVAILABLE') ||
            message.includes('429') ||
            message.includes(
              'RESOURCE_EXHAUSTED'
            )

          if (
            !isTemporaryError ||
            attempt === 3
          ) {
            throw error
          }

          const delay = attempt * 5000

          console.log(
            `Gemini temporarily unavailable. Retrying in ${
              delay / 1000
            }s...`
          )

          await wait(delay)
        }
      }

      const text = response.text

      const cleanedText = text
        .replace(/^```json\s*/i, '')
        .replace(/^```\s*/i, '')
        .replace(/\s*```$/i, '')
        .trim()

      const result =
        JSON.parse(cleanedText)

      if (
        !result.rootCause ||
        !result.explanation ||
        !result.suggestedFix ||
        !result.file ||
        typeof result.line !== 'number' ||
        !result.crashLocation ||
        !result.crashLocation.file ||
        typeof result.crashLocation.line !==
          'number' ||
        typeof result.crashLocation.column !==
          'number' ||
        !Array.isArray(result.codeContext) ||
        !result.oldCode ||
        !result.newCode
      ) {
        throw new Error(
          'AI returned an incomplete analysis'
        )
      }

      result.confidence = Math.max(
        0,
        Math.min(
          100,
          Number(result.confidence) || 0
        )
      )

      console.log(
        `Gemini analysis successful using ${model}`
      )

      console.log(
        'Old code:',
        result.oldCode
      )

      console.log(
        'New code:',
        result.newCode
      )

      return result
    } catch (error) {
      lastError = error

      console.error(
        `Gemini model failed: ${model}`
      )

      console.error(error.message)

      continue
    }
  }

  throw (
    lastError ||
    new Error('All Gemini models failed')
  )
}

module.exports = {
  analyzeBug,
}