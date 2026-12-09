import { useEffect, useRef, useState } from 'react'

const button = 'tool-button tool-button--primary px-5'
const input = 'tool-input'
const card = 'tool-panel'
const storageKey = 'ai-ascend-qna-speaker'
function savedSession() {
  try { return JSON.parse(localStorage.getItem(storageKey)) } catch { return null }
}
function request(socket, event, data) {
  return new Promise(resolve => socket.timeout(8000).emit(event, data, (error, result) =>
    resolve(error ? { success: false, error: 'Connection timed out. Please try again.' } : result)))
}

export default function LiveQuestionsScreen({ socket, onBack, guestOnly = false }) {
  const params = new URLSearchParams(window.location.search)
  const [code, setCode] = useState(() => params.get('qna')?.toUpperCase() || '')
  const [hostToken, setHostToken] = useState(() => {
    const saved = savedSession()
    return saved && saved.code === params.get('qna')?.toUpperCase() && !params.has('display') ? saved.hostToken : ''
  })
  const [board, setBoard] = useState(null)
  const [isHost, setIsHost] = useState(false)
  const [connected, setConnected] = useState(socket.connected)
  const [ready, setReady] = useState(false)
  const [title, setTitle] = useState('Live Q&A')
  const [joinCode, setJoinCode] = useState('')
  const [name, setName] = useState('')
  const [question, setQuestion] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [presenting, setPresenting] = useState(params.has('display'))
  const pendingQuestion = useRef(null)
  const guestUrl = code ? `${window.location.origin}${window.location.pathname}?qna=${encodeURIComponent(code)}` : ''

  useEffect(() => {
    let active = true
    const join = async () => {
      setConnected(true)
      setReady(false)
      if (!code) return
      const result = await request(socket, 'qna-join', { code, hostToken })
      if (!active) return
      if (result?.success) {
        setBoard(result); setIsHost(result.isHost); setReady(true); setError('')
      } else setError(result?.error || 'Could not join the session.')
    }
    const disconnect = () => { setConnected(false); setReady(false) }
    const update = next => { if (next.code === code) setBoard(next) }
    socket.on('connect', join)
    socket.on('disconnect', disconnect)
    socket.on('qna-update', update)
    if (socket.connected) join()
    return () => {
      active = false
      socket.off('connect', join); socket.off('disconnect', disconnect); socket.off('qna-update', update)
      if (code) socket.emit('qna-leave', { code })
    }
  }, [socket, code, hostToken])

  const openSession = (nextCode, token = '') => {
    setBoard(null); setReady(false); setError(''); setNotice(''); setIsHost(false)
    setHostToken(token); setCode(nextCode); setPresenting(false)
    window.history.replaceState({}, '', `${window.location.pathname}?qna=${encodeURIComponent(nextCode)}`)
  }
  const create = async e => {
    e.preventDefault(); setBusy(true); setError('')
    const result = await request(socket, 'qna-create', { title })
    setBusy(false)
    if (!result?.success) return setError(result?.error || 'Could not create the session.')
    openSession(result.code, result.hostToken)
    try { localStorage.setItem(storageKey, JSON.stringify({ code: result.code, hostToken: result.hostToken })) }
    catch { setNotice('Keep this tab open: this browser could not save speaker access.') }
  }
  const submit = async e => {
    e.preventDefault(); setBusy(true); setError(''); setNotice('')
    const draft = { text: question.trim(), name: name.trim() }
    if (!pendingQuestion.current || pendingQuestion.current.text !== draft.text || pendingQuestion.current.name !== draft.name)
      pendingQuestion.current = { ...draft, requestId: crypto.randomUUID() }
    const result = await request(socket, 'qna-submit', { code, ...pendingQuestion.current })
    setBusy(false)
    if (!result?.success) return setError(result?.error || 'Could not send your question.')
    pendingQuestion.current = null; setQuestion(''); setNotice('Your question is now on the live board.')
  }
  const remove = async questionId => {
    setBusy(true); setError('')
    const result = await request(socket, 'qna-delete', { code, hostToken, questionId })
    setBusy(false)
    if (!result?.success) setError(result?.error || 'Could not delete the question.')
  }

  const invite = code && (
    <div className={presenting ? 'stage-invite' : 'tool-panel'}>
      <div className="flex flex-wrap items-center gap-4">
        <img src={`https://api.qrserver.com/v1/create-qr-code/?size=${presenting ? 240 : 160}&data=${encodeURIComponent(guestUrl)}`}
          alt="Scan to ask a question" width={presenting ? 160 : 104} height={presenting ? 160 : 104}
          className="rounded-lg bg-white p-2" />
        <div className="min-w-0">
          <p className="text-sm font-semibold text-muted">Scan to ask or enter code</p>
          <p className="break-all font-mono text-3xl font-bold tracking-wider text-accent sm:text-4xl">{code}</p>
        </div>
      </div>
      {!presenting && (
        <div className="mt-4 flex flex-wrap gap-2">
          <button type="button" className="tool-button tool-button--secondary px-3 text-sm" onClick={async () => {
            try { await navigator.clipboard.writeText(guestUrl); setNotice('Guest link copied.') }
            catch { setError('Could not copy. Select and copy the guest link below.') }
          }}>Copy guest link</button>
          <button type="button" className="tool-button tool-button--secondary px-3 text-sm"
            onClick={() => setPresenting(true)}>Projector view</button>
          {isHost && <a className="tool-button tool-button--ghost px-3 text-sm"
            href={`${guestUrl}&display=1`} target="_blank" rel="noreferrer">Open display in new tab ↗</a>}
          <a href={guestUrl} className="basis-full break-all text-sm text-accent hover:underline">{guestUrl}</a>
        </div>
      )}
      {!board && <button type="button" className="tool-button tool-button--ghost mt-3 px-3 text-sm"
        onClick={() => { setCode(''); setPresenting(false); window.history.replaceState({}, '', window.location.pathname) }}>Try another code</button>}
    </div>
  )

  const questionList = (
    <section aria-labelledby="qna-questions">
      <h2 id="qna-questions" className="mb-4 text-xl font-bold">Questions ({board?.questions.length || 0})</h2>
      <div className="divide-y divide-line border-y border-line" aria-live="polite" aria-relevant="additions removals">
        {board?.questions.map((q) => (
          <article key={q.id} className="py-4">
            <div className="flex items-center justify-between gap-4">
              <p className="break-words text-sm text-muted">{q.name}</p>
              {isHost && !presenting && <button type="button" onClick={() => remove(q.id)}
                disabled={busy || !ready || !connected} aria-label={`Delete question: ${q.text}`}
                className="tool-button tool-button--danger shrink-0 px-3 text-sm">Delete</button>}
            </div>
            <p className={`mt-1 whitespace-pre-wrap break-words leading-snug ${presenting ? 'text-2xl font-semibold sm:text-4xl' : 'text-lg'}`}>{q.text}</p>
          </article>
        ))}
      </div>
      {board && !board.questions.length && <p className="py-6 text-muted">No questions yet. Scan the QR code to send the first question.</p>}
    </section>
  )

  return (
    <main className={`min-h-screen px-5 py-8 sm:px-10 ${presenting ? 'app-stage' : ''}`}>
      <div className={`mx-auto ${presenting ? 'max-w-7xl' : guestOnly || (board && !isHost) ? 'max-w-xl' : 'max-w-5xl'}`}>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          {presenting
            ? <button type="button" className="tool-back mb-0" onClick={() => setPresenting(false)}>← Exit projector view</button>
            : <button type="button" className="tool-back mb-0" onClick={onBack}>← Back</button>}
          <span role="status" className={`text-sm font-semibold ${connected && (!code || ready) ? 'text-success' : 'text-warning'}`}>
            {connected ? (code && !ready ? 'Joining session…' : code ? 'Live' : 'Connected') : 'Reconnecting…'}
          </span>
        </div>

        <h1 className={`mb-5 break-words font-bold tracking-tight ${presenting ? 'text-4xl sm:text-6xl' : 'text-4xl sm:text-5xl'}`}>
          {board?.title || (guestOnly ? 'Join Live Q&A' : 'Live Q&A')}
        </h1>
        {error && <p role="alert" className="mb-4 rounded-xl border border-danger/25 bg-danger/10 p-3 text-danger">{error}</p>}
        {notice && !presenting && <p role="status" className="mb-4 rounded-xl bg-success/10 p-3 text-success">{notice}</p>}

        {!code ? (
          <div className={`grid gap-5 ${guestOnly ? '' : 'sm:grid-cols-2'}`}>
            {!guestOnly && (
              <form onSubmit={create} className={card}>
                <h2 className="mb-4 text-xl font-bold">Create a question board</h2>
                <label htmlFor="qna-title" className="mb-1 block text-sm font-semibold">Session title</label>
                <input id="qna-title" className={input} value={title} onChange={e => setTitle(e.target.value)} maxLength={100} required />
                <button type="submit" className={`${button} mt-4 w-full`} disabled={busy || !connected || !title.trim()}>Create question board</button>
                {savedSession()?.code && <button type="button" className="tool-button tool-button--ghost mt-3 px-3 text-sm" onClick={() => {
                  const saved = savedSession()
                  openSession(saved.code, saved.hostToken)
                }}>Reopen my board ({savedSession().code})</button>}
              </form>
            )}
            <form onSubmit={e => { e.preventDefault(); openSession(joinCode.trim().toUpperCase()) }} className={card}>
              {!guestOnly && <h2 className="mb-4 text-xl font-bold">Join as a guest</h2>}
              <label htmlFor="qna-code" className="mb-1 block text-sm font-semibold">Session code</label>
              <input id="qna-code" className={`${input} font-mono uppercase tracking-widest`} value={joinCode}
                onChange={e => setJoinCode(e.target.value)} maxLength={8} required autoCapitalize="characters" />
              <button type="submit" className={`tool-button tool-button--${guestOnly ? 'primary' : 'secondary'} mt-4 w-full px-5`}
                disabled={!joinCode.trim() || !connected}>Join session</button>
            </form>
          </div>
        ) : presenting || isHost ? (
          <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(17rem,0.45fr)]">
            <div className="order-2 lg:order-1">{questionList}</div>
            <aside className="order-1 lg:order-2">{invite}</aside>
          </div>
        ) : (
          <>
            {board ? (
              <form onSubmit={submit} className={`${card} mb-6`}>
                <label htmlFor="qna-question" className="mb-1 block text-sm font-semibold">Your question</label>
                <textarea id="qna-question" className={input} rows={3} value={question} onChange={e => setQuestion(e.target.value)}
                  maxLength={500} required placeholder="What would you like to ask the speaker?" />
                <label htmlFor="qna-name" className="mb-1 mt-3 block text-sm font-semibold">Name (optional)</label>
                <input id="qna-name" className={input} value={name} onChange={e => setName(e.target.value)}
                  maxLength={60} placeholder="Anonymous" />
                <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                  <span className="text-sm text-muted">{question.length}/500</span>
                  <button type="submit" className={button} disabled={busy || !ready || !connected || !question.trim()}>
                    {busy ? 'Sending…' : 'Send question'}
                  </button>
                </div>
              </form>
            ) : <div className="mb-6">{invite}</div>}
            {questionList}
          </>
        )}
      </div>
    </main>
  )
}
