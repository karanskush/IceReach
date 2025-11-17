import { useId, useState } from 'react'
import './App.css'

const WEBHOOK_URL =
  'https://born-kepler.app.n8n.cloud/webhook/cold-calls'

function App() {
  const inputId = useId()
  const [phoneNumber, setPhoneNumber] = useState('')
  const [status, setStatus] = useState('idle')
  const [message, setMessage] = useState('')

  const isSending = status === 'sending'
  const isValid = phoneNumber.trim().length > 0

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
            <button type="submit" disabled={!isValid || isSending}>
              {isSending ? 'Calling…' : 'Call'}
            </button>
          </div>
        </form>

        <p
          id="call-feedback"
          className={`feedback feedback--${status}`}
          role="status"
        >
          {status === 'idle' ? 'Ready when you are.' : message}
        </p>
      </main>
    </div>
  )
}

export default App
