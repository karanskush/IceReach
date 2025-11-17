import { useId, useRef, useState } from 'react'
import * as XLSX from 'xlsx'
import './App.css'

const WEBHOOK_URL =
  'https://born-kepler.app.n8n.cloud/webhook/cold-calls'

function App() {
  const inputId = useId()
  const fileInputRef = useRef(null)
  const [phoneNumber, setPhoneNumber] = useState('')
  const [status, setStatus] = useState('idle')
  const [message, setMessage] = useState('')

  const isSending = status === 'sending'
  const isValid = phoneNumber.trim().length > 0
  const feedbackTone =
    status.includes('error') ? 'error' : status.includes('success') ? 'success' : 'neutral'

  const parseNumbersFromText = (text) =>
    text
      .split(/[\n,]/g)
      .map((entry) => entry.trim())
      .filter(Boolean)
      .join(', ')

  const parseNumbersFromSheet = (sheet) => {
    const rows = XLSX.utils.sheet_to_json(sheet, { header: 1 })
    return rows
      .map((row) => (Array.isArray(row) ? row[0] : row))
      .map((value) => (typeof value === 'number' ? String(value) : String(value || '').trim()))
      .filter(Boolean)
      .join(', ')
  }

  const handleFileSelection = async (event) => {
    const file = event.target.files?.[0]
    if (!file) return

    const resetInput = () => {
      if (fileInputRef.current) {
        fileInputRef.current.value = ''
      }
    }

    try {
      let importedNumbers = ''

      if (file.type === 'text/plain' || /\.txt$/i.test(file.name)) {
        const text = await file.text()
        importedNumbers = parseNumbersFromText(text)
      } else if (
        file.type === 'text/csv' ||
        /\.csv$/i.test(file.name) ||
        /\.xlsx?$/i.test(file.name)
      ) {
        const buffer = await file.arrayBuffer()
        const workbook = XLSX.read(buffer, { type: 'array' })
        const firstSheet = workbook.SheetNames[0]
        const sheet = workbook.Sheets[firstSheet]

        if (!sheet) {
          throw new Error('Could not find data in the uploaded file.')
        }

        importedNumbers = parseNumbersFromSheet(sheet)
      } else {
        throw new Error('Unsupported file type. Use .txt, .csv, or .xlsx.')
      }

      if (!importedNumbers) {
        throw new Error('No numbers detected. Ensure one number per row or comma separated.')
      }

      setPhoneNumber(importedNumbers)
      setStatus('import-success')
      setMessage('Numbers imported. Review or edit before calling.')
    } catch (error) {
      setStatus('import-error')
      setMessage(error instanceof Error ? error.message : 'Failed to import numbers.')
    } finally {
      resetInput()
    }
  }

  const triggerFileDialog = () => {
    fileInputRef.current?.click()
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    if (!isValid || isSending) return

    setStatus('sending')
    setMessage('')

    try {
      const response = await fetch(WEBHOOK_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ phoneNumbers: phoneNumber.trim() }),
      })

      if (!response.ok) {
        const errorBody = await response.text()
        throw new Error(errorBody || 'Unable to trigger call')
      }

      setStatus('success')
      setMessage('Call request queued successfully.')
      setPhoneNumber('')
    } catch (error) {
      setStatus('error')
      setMessage(
        error instanceof Error
          ? error.message
          : 'Something went wrong. Please try again.'
      )
    }
  }

  return (
    <div className="app-shell">
      <main className="panel">
        <header className="panel__header">
          <p className="eyebrow">AI-assisted cold calling</p>
          <h1>IceReach</h1>
          <p className="lede">
            Drop a number, tap call, and IceReach routes it through the n8n flow
            instantly.
          </p>
        </header>

        <form className="call-form" onSubmit={handleSubmit}>
          <label className="field-label" htmlFor={inputId}>
            Phone number
          </label>

          <div className="import-actions">
            <button
              type="button"
              className="import-button"
              onClick={triggerFileDialog}
            >
              Import from file
            </button>
            <span className="import-hint">
              Excel: one number per row · Text: comma separated
            </span>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept=".txt,.csv,.xlsx,.xls,text/plain"
            className="sr-only"
            onChange={handleFileSelection}
            tabIndex={-1}
          />
          <div className="field-row">
            <input
              id={inputId}
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              placeholder="+1 555 123 9876"
              value={phoneNumber}
              onChange={(event) => setPhoneNumber(event.target.value)}
              aria-invalid={status === 'error'}
              aria-describedby="call-feedback"
            />
            <button
              type="submit"
              className="call-button"
              disabled={!isValid || isSending}
            >
              {isSending ? 'Calling…' : 'Call'}
            </button>
          </div>
        </form>

        <p
          id="call-feedback"
          className={`feedback feedback--${feedbackTone}`}
          role="status"
        >
          {status === 'idle' ? 'Ready when you are.' : message}
        </p>
      </main>
    </div>
  )
}

export default App
