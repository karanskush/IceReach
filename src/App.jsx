import { useId, useRef, useState } from 'react'
import * as XLSX from 'xlsx'
import './App.css'

const WEBHOOK_URL =
  'https://born-kepler.app.n8n.cloud/webhook/cold-calls'

const ELEVENLABS_API_URL = 'https://api.elevenlabs.io/v1/convai/agents'

function App() {
  const inputId = useId()
  const fileInputRef = useRef(null)
  const [phoneNumber, setPhoneNumber] = useState('')
  const [status, setStatus] = useState('idle')
  const [message, setMessage] = useState('')

  // Agent metadata state
  const [companyName, setCompanyName] = useState('')
  const [sellingPoint, setSellingPoint] = useState('')
  const [agentStatus, setAgentStatus] = useState('idle')
  const [agentMessage, setAgentMessage] = useState('')
  const [activeTab, setActiveTab] = useState('calls')

  const isSending = status === 'sending'
  const isValid = phoneNumber.trim().length > 0
  const feedbackTone =
    status.includes('error') ? 'error' : status.includes('success') ? 'success' : 'neutral'

  const isUpdatingAgent = agentStatus === 'updating'
  const isAgentFormValid = companyName.trim().length > 0 && sellingPoint.trim().length > 0
  const agentFeedbackTone =
    agentStatus.includes('error') ? 'error' : agentStatus.includes('success') ? 'success' : 'neutral'

  const tabs = [
    {
      id: 'calls',
      label: 'Call Launcher',
      hint: 'Spin up outbound flows instantly',
    },
    {
      id: 'agent',
      label: 'Agent Settings',
      hint: 'Refresh ElevenLabs persona metadata',
    },
  ]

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

  const handleAgentUpdate = async (event) => {
    event.preventDefault()
    if (!isAgentFormValid || isUpdatingAgent) return

    const apiKey = import.meta.env.VITE_XI_API_KEY
    const agentId = import.meta.env.VITE_ELEVENLABS_AGENT_ID

    if (!apiKey) {
      setAgentStatus('error')
      setAgentMessage('XI_API_KEY is not set. Please add it to your .env file.')
      return
    }

    if (!agentId) {
      setAgentStatus('error')
      setAgentMessage('VITE_ELEVENLABS_AGENT_ID is not set. Please add it to your .env file.')
      return
    }

    setAgentStatus('updating')
    setAgentMessage('')

    try {
      const response = await fetch(`${ELEVENLABS_API_URL}/${agentId.trim()}`, {
        method: 'PATCH',
        headers: {
          'xi-api-key': apiKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          conversation_config: {
            agent: {
              dynamic_variables: {
                dynamic_variable_placeholders: {
                  company_name: companyName.trim(),
                  selling_point: sellingPoint.trim(),
                },
              },
            },
          },
        }),
      })

      if (!response.ok) {
        let errorMessage = `HTTP ${response.status}: Unable to update agent`
        try {
          const errorBody = await response.json()
          errorMessage = errorBody.error || errorBody.message || errorMessage
        } catch {
          const errorText = await response.text()
          errorMessage = errorText || errorMessage
        }
        throw new Error(errorMessage)
      }

      setAgentStatus('success')
      setAgentMessage('Agent metadata updated successfully.')
    } catch (error) {
      setAgentStatus('error')
      setAgentMessage(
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

        <nav className="panel-tabs" role="tablist" aria-label="IceReach views">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              id={`tab-${tab.id}`}
              role="tab"
              type="button"
              aria-selected={activeTab === tab.id}
              aria-controls={`panel-${tab.id}`}
              className={`panel-tab${activeTab === tab.id ? ' is-active' : ''}`}
              onClick={() => setActiveTab(tab.id)}
            >
              <span className="panel-tab__label">{tab.label}</span>
              <span className="panel-tab__hint">{tab.hint}</span>
            </button>
          ))}
        </nav>

        {activeTab === 'calls' && (
          <section
            id="panel-calls"
            role="tabpanel"
            aria-labelledby="tab-calls"
            className="tab-panel"
          >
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
          </section>
        )}

        {activeTab === 'agent' && (
          <section
            id="panel-agent"
            role="tabpanel"
            aria-labelledby="tab-agent"
            className="tab-panel agent-config-section"
          >
            <header className="agent-config__header">
              <h2 className="agent-config__title">Agent Configuration</h2>
              <p className="agent-config__lede">
                Update your ElevenLabs agent metadata (company name and selling point)
              </p>
            </header>

            <form className="agent-config-form" onSubmit={handleAgentUpdate}>
              <div className="agent-field">
                <label className="field-label" htmlFor="company-name">
                  Company Name
                </label>
                <input
                  id="company-name"
                  type="text"
                  placeholder="New Co"
                  value={companyName}
                  onChange={(event) => setCompanyName(event.target.value)}
                  aria-invalid={agentStatus === 'error'}
                />
              </div>

              <div className="agent-field">
                <label className="field-label" htmlFor="selling-point">
                  Selling Point
                </label>
                <input
                  id="selling-point"
                  type="text"
                  placeholder="Lightning-fast onboarding"
                  value={sellingPoint}
                  onChange={(event) => setSellingPoint(event.target.value)}
                  aria-invalid={agentStatus === 'error'}
                />
              </div>

              <button
                type="submit"
                className="call-button agent-button"
                disabled={!isAgentFormValid || isUpdatingAgent}
              >
                {isUpdatingAgent ? 'Updating…' : 'Update Agent'}
              </button>
            </form>

            <p
              className={`feedback feedback--${agentFeedbackTone}`}
              role="status"
            >
              {agentStatus === 'idle' ? 'Configure agent metadata above.' : agentMessage}
            </p>
          </section>
        )}
      </main>
    </div>
  )
}

export default App
