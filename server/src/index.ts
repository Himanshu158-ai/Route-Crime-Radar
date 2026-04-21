// src/index.ts
import express, { Request, Response } from 'express'
import cors from 'cors'
import dotenv from 'dotenv'


dotenv.config()

const app = express()
const allowedOrigins = ["http://localhost:5173"]
app.use(cors(
  {
    origin: allowedOrigins,
    credentials: true
  }
))
app.use(express.json())


app.post('/api/crime', (req: Request, res: Response) => {
  const { checkpoints } = req.body
  console.log("Checkpoints:", checkpoints)
  res.json({ message: 'Crime reported successfully' })
})

app.get('/', (req: Request, res: Response) => {
  res.json({ message: 'Safe Route Backend Running! 🚀' })
})

const PORT = process.env.PORT || 5000
app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`)
})