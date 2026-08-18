const express = require('express')
const cors = require('cors')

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

app.listen(PORT, () => {
  console.log(`DevLens Agent running on http://localhost:${PORT}`)
})