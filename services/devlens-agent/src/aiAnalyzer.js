const { GoogleGenAI } = require('@google/genai')

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
})

async function analyzeBug({
  errorMessage,
  userExplanation,
  investigation,
}) {
  const prompt = `
You are DevLens, an expert software debugging assistant.

Analyze the following bug using the supplied repository investigation.

ERROR:
${errorMessage}

USER EXPLANATION:
${userExplanation}

INVESTIGATION:
${JSON.stringify(investigation, null, 2)}

Return ONLY valid JSON.

The JSON must have exactly these fields:

{
  "rootCause": "short explanation of the root cause",
  "explanation": "clear explanation of why the error happens",
  "suggestedFix": "specific code fix",
  "confidence": 0,
  "file": "affected file path",
  "line": 0
}

Rules:
- confidence must be a number from 0 to 100
- line must be a number
- file must be the most relevant file from the evidence
- Do not use markdown
- Do not wrap the JSON in code fences
`

  const models = [
    process.env.GEMINI_MODEL || 'models/gemini-3.6-flash',
    'models/gemini-2.5-flash',
  ]

  let lastError = null

  for (const model of models) {
    try {
      console.log(`Trying Gemini model: ${model}`)

      const response = await ai.models.generateContent({
        model,
        contents: prompt,
      })

      let text = response.text

      const cleanedText = text
        .replace(/^```json\s*/i, '')
        .replace(/^```\s*/i, '')
        .replace(/\s*```$/i, '')
        .trim()

      const result = JSON.parse(cleanedText)

      if (
        !result.rootCause ||
        !result.explanation ||
        !result.suggestedFix ||
        !result.file ||
        typeof result.line !== 'number'
      ) {
        throw new Error('AI returned an incomplete analysis')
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

  throw lastError || new Error('All Gemini models failed')
}

module.exports = {
  analyzeBug,
}