# 🔍 DevLens

### AI-Powered Visual Debugging Assistant

DevLens helps developers debug software issues by simply recording or uploading a video of the problem.

It analyzes visible errors, terminal output, and source code using AI to identify the likely root cause and suggest a fix.

## 🚀 Features

- 🎥 Record or upload bug videos
- 🤖 AI-powered multi-frame analysis
- 🔍 Root cause detection
- 📂 File and line identification
- 💡 Beginner-friendly bug explanation
- 🔧 Suggested code fixes
- ↩️ Apply and rollback fixes
- 🐛 Bug history

## 🛠️ Tech Stack

**Frontend:** React, Vite  
**Backend:** Node.js, Express  
**AI:** Google Gemini  
**Video:** Frame extraction + multimodal analysis

## 🏗️ Project Structure

```text
apps/
 ├── phone/        # Main DevLens interface
 └── demo-app/     # Bug testing application

services/
 └── devlens-agent/ # Backend + AI analysis
