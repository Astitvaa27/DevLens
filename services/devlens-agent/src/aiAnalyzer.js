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

console.log('Raw Gemini response:', text)

let cleanedText = text
  .replace(/```json/gi, '')
  .replace(/```/g, '')
  .trim()

// Extract only the JSON object if Gemini adds extra text
const jsonStart = cleanedText.indexOf('{')
const jsonEnd = cleanedText.lastIndexOf('}')

if (jsonStart === -1 || jsonEnd === -1) {
  throw new Error(
    `Gemini did not return valid JSON. Response: ${cleanedText}`
  )
}

cleanedText = cleanedText.slice(
  jsonStart,
  jsonEnd + 1
)

const result = JSON.parse(cleanedText)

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

      let confidence = Number(result.confidence) || 0

// If AI returns decimal confidence like 0.98,
// convert it to percentage (98)
if (confidence > 0 && confidence <= 1) {
  confidence = confidence * 100
}

result.confidence = Math.round(
  Math.max(0, Math.min(100, confidence))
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

async function analyzeVideoFrames(frames) {
  const prompt = `
You are DevLens, an expert software debugging assistant.

The user uploaded a video showing a software bug, error message,
browser screen, terminal output, and/or source code.

You are receiving multiple frames extracted from that video.

Carefully inspect ALL frames together.

Your job is to:

1. Read visible error messages.
2. Read visible source code.
3. Identify the most likely root cause.
4. Explain why it happens.
5. Identify the exact file and line where the root cause exists.
6. Extract the exact incorrect source code.
7. Provide the smallest possible executable replacement.

Return ONLY one valid JSON object.

Your response must start with { and end with }.

Use exactly this structure:

{
  "rootCause": "short explanation of the root cause",
  "explanation": "clear beginner-friendly explanation",
  "suggestedFix": "short human-readable explanation",
  "confidence": 0,
  "file": "relative path from the project root",
  "line": 0,
  "crashLocation": {
    "file": "relative path from the project root",
    "line": 0,
    "column": 0
  },
  "oldCode": "exact existing source code",
  "newCode": "exact executable replacement source code"
}

IMPORTANT RULES:

- Use ONLY information supported by the video frames.
- Combine information from all frames.
- Do not invent filenames, line numbers, or code.
- file MUST be relative to the project root.

CORRECT:
"src/components/ProductList.jsx"

WRONG:
"apps/demo-app/src/components/ProductList.jsx"

WRONG:
"C:\\Users\\Astitva\\DevLens\\apps\\demo-app\\src\\components\\ProductList.jsx"

- oldCode MUST contain actual source code, not an explanation.
- newCode MUST contain actual executable source code, not an explanation.
- oldCode must exactly match the visible incorrect code.
- Keep oldCode and newCode as small as possible.
- The replacement must directly fix the problem.

Example:

If visible code is:

const [products] = useState()

Return:

"oldCode": "const [products] = useState()",
"newCode": "const [products] = useState([])"

NOT:

"oldCode": "Initialize products correctly"

NOT:

"newCode": "Initialize products with an empty array"

If exact code is not clearly visible, return:

"oldCode": "",
"newCode": ""

If the exact line is not known, return 0.

If the exact file is not known, return "".

Do not use markdown.
Do not use code fences.
Do not write any text before or after the JSON.
`

  const model =
    process.env.GEMINI_MODEL ||
    'models/gemini-3.6-flash'

  console.log(
    `Analyzing ${frames.length} video frames with Gemini...`
  )

  const imageParts = frames.map((frame) => ({
    inlineData: {
      mimeType: 'image/jpeg',
      data: frame.toString('base64'),
    },
  }))

  const response =
    await ai.models.generateContent({
      model,
      contents: [
        {
          role: 'user',
          parts: [
            {
              text: prompt,
            },
            ...imageParts,
          ],
        },
      ],
    })

  const text = response.text || ''

  console.log(
    'Raw Gemini video response:',
    text
  )

  // Extract JSON even if Gemini adds extra text
  const jsonMatch = text.match(
    /\{[\s\S]*\}/
  )

  if (!jsonMatch) {
    throw new Error(
      'Gemini did not return a valid JSON object'
    )
  }

  let result

  try {
    result = JSON.parse(
      jsonMatch[0]
    )
  } catch (error) {
    console.error(
      'Failed to parse Gemini JSON:',
      jsonMatch[0]
    )

    throw new Error(
      'Gemini returned invalid JSON'
    )
  }

  // Normalize file paths
  if (result.file) {
    result.file = result.file
      .replace(/\\/g, '/')
      .replace(/^apps\/demo-app\//, '')
      .replace(/^\/+/, '')
  }

  if (
    result.crashLocation &&
    result.crashLocation.file
  ) {
    result.crashLocation.file =
      result.crashLocation.file
        .replace(/\\/g, '/')
        .replace(/^apps\/demo-app\//, '')
        .replace(/^\/+/, '')
  }

  result.line = Number(result.line) || 0

  if (!result.crashLocation) {
    result.crashLocation = {
      file: '',
      line: 0,
      column: 0,
    }
  }

  result.crashLocation.line =
    Number(result.crashLocation.line) || 0

  result.crashLocation.column =
    Number(result.crashLocation.column) || 0

  let confidence = Number(result.confidence) || 0

// Convert decimal confidence like 0.98 into 98
if (confidence > 0 && confidence <= 1) {
  confidence = confidence * 100
}

result.confidence = Math.round(
  Math.max(0, Math.min(100, confidence))
)

  result.oldCode =
    typeof result.oldCode === 'string'
      ? result.oldCode.trim()
      : ''

  result.newCode =
    typeof result.newCode === 'string'
      ? result.newCode.trim()
      : ''

  if (
    !result.rootCause ||
    !result.explanation ||
    !result.suggestedFix
  ) {
    throw new Error(
      'AI returned an incomplete video analysis'
    )
  }

  console.log(
    'Video AI analysis successful'
  )

  console.log(
    'Detected file:',
    result.file
  )

  console.log(
    'Detected line:',
    result.line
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
}

async function explainBug({
  rootCause,
  explanation,
  suggestedFix,
  file,
  line,
}) {
  const prompt = `
You are DevLens, a friendly software debugging teacher.

A user has already received this technical bug diagnosis:

ROOT CAUSE:
${rootCause}

TECHNICAL EXPLANATION:
${explanation}

SUGGESTED FIX:
${suggestedFix || 'Not available'}

FILE:
${file || 'Not detected'}

LINE:
${line || 'Not detected'}

Explain this bug in very simple, beginner-friendly language.

Return ONLY valid JSON in exactly this format:

{
  "whatHappened": "simple explanation of what happened",
  "whyItHappened": "simple explanation of why it happened",
  "howToFixIt": "simple explanation of how the fix solves the problem",
  "analogy": "a simple real-world analogy that helps understand the bug"
}

IMPORTANT RULES:
- Use simple language.
- Avoid unnecessary technical jargon.
- Do not invent information not present in the diagnosis.
- Make the explanation helpful for a beginner.
- Do not use markdown.
- Do not wrap the JSON in code fences.
`

  const model =
    process.env.GEMINI_MODEL ||
    'models/gemini-3.6-flash'

  const response =
    await ai.models.generateContent({
      model,
      contents: prompt,
    })

  const text = response.text

  const cleanedText = text
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim()

  return JSON.parse(cleanedText)
}

module.exports = {
  analyzeBug,
  analyzeVideoFrames,
  explainBug,
}