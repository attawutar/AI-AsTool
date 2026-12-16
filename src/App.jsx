import { useState, useEffect, useCallback, useRef } from 'react'
import { io } from 'socket.io-client'
import PDFToolsScreen from './PDFTools'
import LiveQuestionsScreen from './LiveQuestions'
import SessionQr, { sessionLink } from './SessionQr'
import PageLink from './PageLink'
import { pageAt, pagePaths, replaceSearchParam } from './routes'
import { maxOptions } from '../poll-config.json'

// ─── Socket singleton ─────────────────────────────────────────────────────────
let _socket = null
function getSocket() {
  if (!_socket) {
    _socket = io(window.location.origin, { transports: ['websocket', 'polling'] })
  }
  return _socket
}

function joinByCode(event, code, onResult) {
  let active = true
  getSocket().timeout(8000).emit(event, { code: code.trim().toUpperCase() }, (error, result) => {
    if (active) onResult(error ? { error: 'Connection timed out. Try again.' } : result)
  })
  return () => { active = false }
}

// ─── useLocalStorage hook ─────────────────────────────────────────────────────
function useLocalStorage(key, defaultValue) {
  const [value, setValue] = useState(() => {
    try { const s = localStorage.getItem(key); return s !== null ? JSON.parse(s) : defaultValue }
    catch { return defaultValue }
  })
  const set = useCallback(v => {
    setValue(prev => {
      const next = typeof v === 'function' ? v(prev) : v
      try { localStorage.setItem(key, JSON.stringify(next)) } catch {}
      return next
    })
  }, [key])
  return [value, set]
}

// ─── Icebreaker questions ─────────────────────────────────────────────────────
const QUESTIONS = [
  { q: 'If you could have any superpower, what would it be and why?', cat: '🎉 Fun' },
  { q: "What's your most unpopular opinion?", cat: '🎉 Fun' },
  { q: 'What would you do first if you won the lottery tomorrow?', cat: '🎉 Fun' },
  { q: 'If you could only eat one food forever, what would it be?', cat: '🎉 Fun' },
  { q: 'Would you rather have no internet for a month or no AC for a month in Thailand?', cat: '🎉 Fun' },
  { q: "What's the most embarrassing song on your playlist?", cat: '🎉 Fun' },
  { q: 'If your life had a theme song, what would it be?', cat: '🎨 Creative' },
  { q: 'If you were an animal, which one and why?', cat: '🎨 Creative' },
  { q: 'Describe your ideal Saturday in exactly 3 words.', cat: '🎨 Creative' },
  { q: "What's a skill you've always wanted to learn but never started?", cat: '🎨 Creative' },
  { q: 'If you could swap lives with anyone for one day, who would it be?', cat: '🎨 Creative' },
  { q: 'What one thing changed your perspective on life?', cat: '💭 Deep' },
  { q: "What are you proud of that you rarely talk about?", cat: '💭 Deep' },
  { q: 'What does success look like to you in 5 years?', cat: '💭 Deep' },
  { q: 'Who has had the biggest impact on your life, and how?', cat: '💭 Deep' },
  { q: 'What advice would you give your 16-year-old self?', cat: '💭 Deep' },
  { q: 'What did you imagine university life would be like vs. reality?', cat: '🎓 Campus' },
  { q: "What's the most useful thing you've learned at university so far?", cat: '🎓 Campus' },
  { q: 'If you could add one course to the curriculum, what would it be?', cat: '🎓 Campus' },
  { q: "What's your go-to stress relief during exam season?", cat: '🎓 Campus' },
  { q: "What's the best thing about AI Ascend?", cat: '🎓 Campus' },
  { q: 'Share one thing nobody here knows about you.', cat: '🤝 Team' },
  { q: "What's your hidden talent?", cat: '🤝 Team' },
  { q: 'Describe yourself in one emoji and explain why.', cat: '🤝 Team' },
  { q: 'What one thing do you want to accomplish at this event today?', cat: '🤝 Team' },
  { q: "What's your favourite way to contribute to a team?", cat: '🤝 Team' },
]

const WHEEL_COLORS = ['#06b6d4','#8b5cf6','#10b981','#f59e0b','#ec4899','#6366f1','#ef4444','#14b8a6','#f97316','#a855f7']

// ─── Shared UI ────────────────────────────────────────────────────────────────
function Panel({ children, className = '', ...rest }) {
  return <div {...rest} className={`tool-panel ${className}`}>{children}</div>
}

function Button({ children, onClick, variant = 'primary', className = '', disabled = false, size = 'md', ...rest }) {
  const sizes = { sm: 'px-3 py-1.5 text-sm', md: 'px-5 py-2.5 text-base', lg: 'px-6 py-3 text-lg' }

  return (
    <button type="button" {...rest} onClick={onClick} disabled={disabled}
      className={`tool-button tool-button--${variant} ${sizes[size]} ${className}`}>
      {children}
    </button>
  )
}

function ToolHeading({ children }) {
  return <h1 className="mb-6 text-3xl font-bold tracking-tight sm:text-4xl">{children}</h1>
}

function Spinner() {
  return <span role="status" aria-label="Loading" className="tool-spinner" />
}

function BackBtn({ onBack }) {
  return <button type="button" onClick={onBack} className="tool-back">← Back</button>
}

function JoiningSession({ title, message, onBack }) {
  return (
    <main className="mx-auto min-h-screen max-w-sm px-4 py-10">
      <BackBtn onBack={onBack} />
      <ToolHeading>{title}</ToolHeading>
      <Panel className="flex items-center gap-3 text-muted">
        <Spinner />
        <p>{message}</p>
      </Panel>
    </main>
  )
}

function SessionInvite({ activity, code, codeLabel, instruction }) {
  const link = sessionLink(activity, code)
  return (
    <Panel className="mb-4 flex flex-wrap items-center gap-x-5 gap-y-3">
      <SessionQr link={link} alt={`QR code. ${instruction}`} />
      <div className="min-w-0 flex-1 basis-36">
        <p className="text-base font-bold">{instruction}</p>
        <p className="mt-2 text-sm text-muted">{codeLabel}</p>
        <p className="font-mono text-3xl font-bold tracking-widest text-accent">{code}</p>
        <a href={link} target="_blank" rel="noreferrer"
          className="mt-2 inline-block text-sm font-semibold text-accent underline underline-offset-2">
          Open participant link <span aria-hidden="true">↗</span>
        </a>
      </div>
    </Panel>
  )
}

// ─── EmojiParticles ───────────────────────────────────────────────────────────
function EmojiParticles({ emojis = ['🎉','⭐','🎊','✨'] }) {
  const items = Array.from({ length: 12 }, (_, i) => ({
    emoji: emojis[i % emojis.length], id: i,
    x: Math.random() * 100, delay: Math.random() * 2, dur: 2 + Math.random() * 2
  }))
  return (
    <>
      <style>{`@keyframes emojiPop{0%{transform:translateY(0) scale(0);opacity:1}100%{transform:translateY(-120px) scale(1.4);opacity:0}}`}</style>
      <div className="fixed inset-0 pointer-events-none overflow-hidden">
        {items.map(p => (
          <div key={p.id} className="absolute text-2xl" style={{
            left: `${p.x}%`, bottom: '20%',
            animation: `emojiPop ${p.dur}s ease-out ${p.delay}s infinite`
          }}>{p.emoji}</div>
        ))}
      </div>
    </>
  )
}

const liveTools = [
  ['host', 'Group Randomizer', 'Make teams from a shared room'],
  ['qna', 'Live Q&A', 'Collect questions and put them on screen'],
  ['poll', 'Live Poll', 'Ask a question and see the votes'],
  ['scoreboard', 'Team Scoreboard', 'Keep score for multiple teams'],
]

const activityTools = [
  ['timer', 'Countdown Timer', 'Show the time remaining'],
  ['lucky-draw', 'Lucky Draw', 'Draw names for prizes'],
  ['spin-wheel', 'Spin the Wheel', 'Pick from your own list'],
  ['icebreaker', 'Icebreaker', 'Start a conversation'],
  ['seating', 'Seating Planner', 'Assign people to tables'],
  ['qr-generator', 'QR Generator', 'Turn a link into a QR code'],
]

function ToolIndex({ id, title, tools, onNavigate }) {
  return (
    <section id={id} className="scroll-mt-5">
      <h2 className="border-b-2 border-ink pb-2 text-xl font-bold tracking-tight">{title}</h2>
      {tools.map(([tool, name, detail]) => (
        <PageLink className="tool-index-row" key={tool} href={pagePaths[tool]} onNavigate={onNavigate}>
          <span>
            <span className="block font-bold">{name}</span>
            <span className="block text-sm text-muted">{detail}</span>
          </span>
          <span className="shrink-0 text-accent" aria-hidden="true">↗</span>
        </PageLink>
      ))}
    </section>
  )
}

function WelcomeScreen({ onNavigate }) {
  const [joinTool, setJoinTool] = useState('participant')

  return (
    <div className="min-h-screen">
      <header className="border-b border-line">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-6 gap-y-2 px-5 py-4 sm:px-10">
          <div className="flex items-center gap-3">
            <span aria-hidden="true" className="brand-mark">A</span>
            <span className="text-lg font-bold tracking-tight">AI Ascend</span>
          </div>
          <nav aria-label="Tools" className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm font-semibold sm:gap-x-6">
            <a href="#live" className="py-2 hover:underline">Live sessions</a>
            <a href="#activities" className="py-2 hover:underline">Activities</a>
            <PageLink href={pagePaths['pdf-tools']} onNavigate={onNavigate} className="py-2 hover:underline">PDF tools</PageLink>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-5 pb-12 sm:px-10">
        <div className="home-start">
          <section>
            <h1 className="home-title">Event<br className="hidden sm:block" /> Helper<span aria-hidden="true" className="text-accent">.</span></h1>
            <p className="mt-4 max-w-xs text-lg leading-snug text-muted">Run Q&amp;A, polls and group activities from your browser.</p>
            <PageLink href={pagePaths.qna} onNavigate={onNavigate} className="tool-button tool-button--primary mt-5 px-5 py-2.5">Open Live Q&amp;A <span aria-hidden="true">↗</span></PageLink>
          </section>

          <form className="join-ticket" onSubmit={event => { event.preventDefault(); onNavigate(pagePaths[joinTool]) }}>
            <h2 className="text-2xl font-bold tracking-tight">Join a session</h2>
            <label htmlFor="join-tool" className="mt-3 block text-sm font-semibold">Activity</label>
            <select id="join-tool" className="tool-input mt-1" value={joinTool} onChange={event => setJoinTool(event.target.value)}>
              <option value="participant">Group Randomizer</option>
              <option value="poll-join">Live Poll</option>
              <option value="qna-join">Live Q&amp;A</option>
              <option value="scoreboard-watch">Team Scoreboard</option>
            </select>
            <button type="submit" className="tool-button tool-button--primary mt-3 w-full px-4">Continue <span aria-hidden="true">→</span></button>
          </form>
        </div>

        <div className="grid items-start gap-8 md:grid-cols-2 lg:gap-12">
          <ToolIndex id="live" title="Live sessions" tools={liveTools} onNavigate={onNavigate} />
          <ToolIndex id="activities" title="Activity tools" tools={activityTools} onNavigate={onNavigate} />
        </div>
        <div className="mt-8">
          <ToolIndex id="files" title="Files & images" tools={[
            ['pdf-tools', 'PDF Tools', 'Merge, edit and convert documents and images'],
          ]} onNavigate={onNavigate} />
        </div>
      </main>
    </div>
  )
}

// ─── Group Randomizer: Host ───────────────────────────────────────────────────
function HostScreen({ onBack }) {
  const socket = getSocket()
  const [phase, setPhase] = useState('creating')
  const [roomCode, setRoomCode] = useState('')
  const [participants, setParticipants] = useState([])
  const [groups, setGroups] = useState(null)
  const [numGroups, setNumGroups] = useState(2)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    socket.emit('create-room', ({ success, roomCode: code, error: err }) => {
      if (success) { setRoomCode(code); setPhase('lobby') }
      else setError(err || 'Failed to create room')
    })
    socket.on('room-update', ({ participants: p, groups: g }) => { setParticipants(p); setGroups(g) })
    socket.on('groups-randomized', ({ groups: g }) => { setGroups(g); setPhase('results') })
    return () => { socket.off('room-update'); socket.off('groups-randomized') }
  }, [])

  const randomize = () => {
    setLoading(true)
    socket.emit('set-num-groups', { numGroups })
    socket.emit('randomize-groups', ({ success, error: e }) => {
      setLoading(false)
      if (!success) setError(e || 'Randomize failed')
    })
  }
  const reset = () => { socket.emit('reset-groups'); setGroups(null); setPhase('lobby') }

  if (phase === 'creating') return (
    <div className="min-h-screen flex items-center justify-center"><Spinner /></div>
  )

  return (
    <div className="min-h-screen flex flex-col items-center py-10 px-4">
      <div className="w-full max-w-md">
        <BackBtn onBack={onBack} />
        <ToolHeading>Group Randomizer</ToolHeading>

        {phase === 'lobby' && (
          <>
            <SessionInvite activity="group" code={roomCode} codeLabel="Room code" instruction="Scan to join a group" />
            <Panel className="mb-4">
              <p className="text-muted text-xs uppercase tracking-widest mb-2">Participants ({participants.length})</p>
              {participants.length === 0
                ? <p className="text-muted text-sm text-center py-4">Waiting for people to join…</p>
                : <div className="flex flex-wrap gap-2">{participants.map(p => (
                    <span key={p.id} className="px-2.5 py-1 rounded-full bg-soft text-muted text-sm">{p.name}</span>
                  ))}</div>}
            </Panel>
            {participants.length >= 2 && (
              <Panel className="mb-4">
                <label className="text-muted text-xs uppercase tracking-widest block mb-2">Number of Groups</label>
                <div className="flex gap-2 flex-wrap">
                  {Array.from({ length: Math.min(participants.length, 8) - 1 }, (_, i) => i + 2).map(n => (
                    <button key={n} onClick={() => setNumGroups(n)}
                      className={`w-10 h-10 rounded-xl font-bold text-sm transition-all ${numGroups === n ? 'bg-accent text-on-accent' : 'bg-soft text-muted hover:bg-soft'}`}>{n}</button>
                  ))}
                </div>
              </Panel>
            )}
            {error && <p className="text-danger text-sm mb-3">{error}</p>}
            <Button onClick={randomize} disabled={participants.length < 2 || loading} className="w-full">
              {loading ? <Spinner /> : '🎲 Randomize Groups'}
            </Button>
          </>
        )}

        {phase === 'results' && groups && (
          <>
            <EmojiParticles emojis={['🎉','⭐','🎊','✨']} />
            <div className="space-y-3 mb-5">
              {groups.map((g, gi) => (
                <Panel key={gi}>
                  <p className="text-muted text-xs font-semibold uppercase tracking-wider mb-2">{g.name}</p>
                  <div className="flex flex-wrap gap-2">
                    {g.members.map(m => (
                      <span key={m.id} className="px-3 py-1 rounded-full bg-soft text-muted text-sm border border-line">{m.name}</span>
                    ))}
                  </div>
                </Panel>
              ))}
            </div>
            <Button onClick={reset} variant="secondary" className="w-full">↩ Reset & Reshuffle</Button>
          </>
        )}
      </div>
    </div>
  )
}

// ─── Group Randomizer: Participant ────────────────────────────────────────────
function ParticipantJoinScreen({ onBack, initialCode = '' }) {
  const socket = getSocket()
  const [code, setCode] = useState(initialCode)
  const [showRoomCode, setShowRoomCode] = useState(!initialCode)
  const [name, setName] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [joined, setJoined] = useState(false)
  const [groups, setGroups] = useState(null)
  const [participants, setParticipants] = useState([])
  const [myGroupIndex, setMyGroupIndex] = useState(-1)

  useEffect(() => {
    socket.on('room-update', ({ participants: p, groups: g }) => { setParticipants(p); if (g) setGroups(g) })
    socket.on('groups-randomized', ({ groups: g }) => setGroups(g))
    socket.on('host-left', () => { setError('Host ended the session.'); setShowRoomCode(true); setJoined(false) })
    return () => { socket.off('room-update'); socket.off('groups-randomized'); socket.off('host-left') }
  }, [])

  const join = () => {
    if (!code.trim() || !name.trim()) return setError('Enter both a code and your name.')
    setLoading(true); setError('')
    const joinedCode = code.trim().toUpperCase()
    const page = window.location.href
    socket.emit('join-room', { roomCode: joinedCode, name: name.trim() }, ({ success, error: e, groups: g, myGroupIndex: mgi }) => {
      if (window.location.href !== page) return
      setLoading(false)
      if (success) {
        replaceSearchParam('group', joinedCode)
        setJoined(true)
        if (g) { setGroups(g); setMyGroupIndex(mgi ?? -1) }
      }
      else { setShowRoomCode(true); setError(e || 'Could not join.') }
    })
  }

  if (!joined) return (
    <div className="min-h-screen flex flex-col items-center py-10 px-4">
      <div className="w-full max-w-sm">
        <BackBtn onBack={onBack} />
        <ToolHeading>Join a group session</ToolHeading>
        <Panel>
          <form onSubmit={e => { e.preventDefault(); if (!loading) join() }}>
            {showRoomCode ? (
              <>
                <label htmlFor="group-code" className="mb-1 block text-sm font-semibold">Room code</label>
                <input id="group-code" value={code} onChange={e => setCode(e.target.value.toUpperCase())} maxLength={4}
                  autoCapitalize="characters" className="tool-input mb-3 font-mono tracking-widest uppercase" required />
              </>
            ) : <p className="mb-3 text-sm text-muted">Room <span className="font-mono font-semibold">{code}</span></p>}
            <label htmlFor="group-name" className="mb-1 block text-sm font-semibold">Your name</label>
            <input id="group-name" value={name} onChange={e => setName(e.target.value)} maxLength={30}
              autoComplete="name" className="tool-input mb-4" required />
            {error && <p role="alert" className="text-danger text-sm mb-3">{error}</p>}
            <Button type="submit" disabled={loading} className="w-full">
              {loading ? <Spinner /> : 'Join →'}
            </Button>
            {!showRoomCode && <Button variant="ghost" size="sm" className="mt-2 w-full" disabled={loading}
              onClick={() => setShowRoomCode(true)}>Use a different code</Button>}
          </form>
        </Panel>
      </div>
    </div>
  )

  if (groups) {
    const myGroup = myGroupIndex >= 0 ? groups[myGroupIndex] : null
    return (
      <div className="min-h-screen flex flex-col items-center py-10 px-4">
        <EmojiParticles />
        <div className="w-full max-w-sm">
          <ToolHeading>Join a group session</ToolHeading>
          {myGroup && (
            <Panel className="mb-4 text-center border-accent/30">
              <p className="text-accent text-xs font-semibold uppercase tracking-widest mb-1">You are in</p>
              <p className="text-ink text-3xl font-black">{myGroup.name}</p>
            </Panel>
          )}
          <Panel>
            <p className="text-muted text-xs uppercase tracking-widest mb-3">All Groups</p>
            {groups.map((g, i) => (
              <div key={i} className={`mb-3 p-3 rounded-xl ${i === myGroupIndex ? 'bg-accent/10 border border-accent/25' : 'bg-soft'}`}>
                <p className="text-muted text-xs font-semibold mb-1">{g.name}</p>
                <div className="flex flex-wrap gap-1.5">{g.members.map(m => <span key={m.id} className="px-2 py-0.5 rounded-full bg-soft text-muted text-xs">{m.name}</span>)}</div>
              </div>
            ))}
          </Panel>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen flex flex-col items-center py-10 px-4">
      <div className="w-full max-w-sm">
        <ToolHeading>Join a group session</ToolHeading>
        <Panel className="text-center">
          <div className="flex justify-center mb-4"><Spinner /></div>
          <p className="text-ink font-semibold mb-1">You're in! Waiting for host…</p>
          <p className="text-muted text-sm mb-3">Room: <span className="font-mono text-muted">{code}</span></p>
          <p className="text-muted text-xs">{participants.length} participant{participants.length !== 1 ? 's' : ''} joined</p>
        </Panel>
      </div>
    </div>
  )
}

// ─── Countdown Timer ──────────────────────────────────────────────────────────
function playBeep() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)()
    ;[0, 0.4, 0.8].forEach(t => {
      const osc = ctx.createOscillator(), g = ctx.createGain()
      osc.connect(g); g.connect(ctx.destination)
      osc.frequency.value = 880
      g.gain.setValueAtTime(0.3, ctx.currentTime + t)
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + t + 0.3)
      osc.start(ctx.currentTime + t); osc.stop(ctx.currentTime + t + 0.3)
    })
  } catch {}
}

function TimerScreen({ onBack }) {
  const [totalSecs, setTotalSecs] = useLocalStorage('cmkl_timer_secs', 300)
  const [remaining, setRemaining] = useState(totalSecs)
  const [running, setRunning] = useState(false)
  const [fullscreen, setFullscreen] = useState(false)
  const [customMin, setCustomMin] = useState('')
  const [customSec, setCustomSec] = useState('')
  const iRef = useRef(null)

  const presets = [60, 180, 300, 600, 900, 1200, 1800]
  const presetLabel = s => s >= 3600 ? `${s/3600}h` : `${s/60}m`

  const setTimer = secs => {
    clearInterval(iRef.current); setRunning(false)
    setTotalSecs(secs); setRemaining(secs)
  }

  useEffect(() => { setRemaining(totalSecs) }, [totalSecs])

  useEffect(() => {
    if (running) {
      iRef.current = setInterval(() => {
        setRemaining(r => {
          if (r <= 1) { clearInterval(iRef.current); setRunning(false); playBeep(); return 0 }
          return r - 1
        })
      }, 1000)
    } else clearInterval(iRef.current)
    return () => clearInterval(iRef.current)
  }, [running])

  const mm = String(Math.floor(remaining / 60)).padStart(2, '0')
  const ss = String(remaining % 60).padStart(2, '0')
  const pct = totalSecs > 0 ? remaining / totalSecs : 1
  const R = 90, C = 2 * Math.PI * R
  const isLow = pct < 0.25 && remaining > 0
  const isDone = remaining === 0
  const strokeColor = isDone ? 'rgb(var(--danger))' : isLow ? 'rgb(var(--warning))' : 'rgb(var(--accent))'

  const applyCustom = () => {
    const total = (parseInt(customMin) || 0) * 60 + (parseInt(customSec) || 0)
    if (total > 0) { setTimer(total); setCustomMin(''); setCustomSec('') }
  }

  const timerContent = (
    <div className={`flex flex-col items-center ${fullscreen ? 'app-stage min-h-screen justify-center px-4 py-8' : ''}`}>
      {!fullscreen && <div className="w-full"><BackBtn onBack={onBack} /><ToolHeading>Countdown Timer</ToolHeading></div>}
      <div className={`relative flex aspect-square items-center justify-center ${fullscreen ? 'w-full max-w-[24rem]' : 'w-[220px]'}`}>
        <svg viewBox="0 0 220 220" className="w-full h-full -rotate-90">
          <circle cx="110" cy="110" r={R} fill="none" stroke="rgb(var(--line))" strokeWidth="10" />
          <circle cx="110" cy="110" r={R} fill="none" stroke={strokeColor} strokeWidth="10"
            strokeLinecap="round" strokeDasharray={C} strokeDashoffset={C * (1 - pct)}
            style={{ transition: 'stroke-dashoffset 0.8s linear' }} />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <div className={`font-black tabular-nums text-ink ${fullscreen ? 'text-[clamp(3rem,15vw,6rem)]' : 'text-5xl'}`}>{mm}:{ss}</div>
          {isDone && <p className="text-danger text-sm mt-1 animate-pulse font-semibold">Time's up!</p>}
        </div>
      </div>

      {!fullscreen && (
        <>
          <div className="flex gap-2 mt-4 flex-wrap justify-center">
            {presets.map(p => (
              <button key={p} onClick={() => setTimer(p)}
                className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-all ${totalSecs === p ? 'bg-accent text-on-accent' : 'bg-soft text-muted hover:bg-soft'}`}>
                {presetLabel(p)}
              </button>
            ))}
          </div>
          <div className="flex gap-2 mt-3 items-center">
            <input value={customMin} onChange={e => setCustomMin(e.target.value)} placeholder="mm" maxLength={2}
              className="w-14 bg-soft border border-line rounded-lg px-2 py-1.5 text-ink text-center text-sm focus:border-accent" />
            <span className="text-muted font-bold">:</span>
            <input value={customSec} onChange={e => setCustomSec(e.target.value)} placeholder="ss" maxLength={2}
              className="w-14 bg-soft border border-line rounded-lg px-2 py-1.5 text-ink text-center text-sm focus:border-accent" />
            <Button onClick={applyCustom} size="sm" variant="secondary">Set</Button>
          </div>
        </>
      )}

      <div className={`flex gap-3 ${fullscreen ? 'mt-10' : 'mt-5'}`}>
        <Button onClick={() => setRunning(r => !r)} size={fullscreen ? 'lg' : 'md'} disabled={isDone}>
          {running ? '⏸ Pause' : '▶ Start'}
        </Button>
        <Button onClick={() => { clearInterval(iRef.current); setRunning(false); setRemaining(totalSecs) }} variant="secondary" size={fullscreen ? 'lg' : 'md'}>
          ↩ Reset
        </Button>
        {!fullscreen && <Button onClick={() => setFullscreen(true)} variant="secondary" size="md">Projector</Button>}
      </div>
      {fullscreen && (
        <button onClick={() => setFullscreen(false)} className="mt-8 text-muted hover:text-ink text-sm transition-colors">
          Exit fullscreen
        </button>
      )}
    </div>
  )

  if (fullscreen) return timerContent

  return (
    <div className="min-h-screen flex flex-col items-center py-10 px-4">
      <div className="w-full max-w-sm">{timerContent}</div>
    </div>
  )
}

// ─── Live Poll ────────────────────────────────────────────────────────────────
const POLL_COLORS = ['#06b6d4','#8b5cf6','#10b981','#f59e0b']
const pollColor = index => POLL_COLORS[index % POLL_COLORS.length]
const POLL_REACTIONS = [
  { id: 'clap', emoji: '👏', label: 'Clap' },
  { id: 'heart', emoji: '❤️', label: 'Heart' },
  { id: 'laugh', emoji: '😂', label: 'Laugh' },
]

function PollScreen({ onBack, onNavigate, initialMode = 'landing', initialCode = '' }) {
  const [mode, setMode] = useState(initialCode ? 'joining' : initialMode)
  const [question, setQuestion] = useState('')
  const [options, setOptions] = useState(['', ''])
  const [pollCode, setPollCode] = useState('')
  const [pollData, setPollData] = useState(null)
  const [joinCode, setJoinCode] = useState(initialCode)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [ended, setEnded] = useState(false)
  const [nickname, setNickname] = useState('')
  const [nicknameDraft, setNicknameDraft] = useState('')
  const [nicknameError, setNicknameError] = useState('')
  const [savingNickname, setSavingNickname] = useState(false)
  const [participants, setParticipants] = useState([])
  const [reactions, setReactions] = useState({ total: 0, pops: [] })
  const activeCode = mode === 'hosting' ? pollCode : joinCode

  useEffect(() => {
    const s = getSocket()
    const update = ({ code, votes, total, reset }) => {
      if (code !== activeCode) return
      setPollData(d => d ? { ...d, votes, total } : d)
      if (reset) {
        setEnded(false)
        setMode(current => current === 'voted' ? 'voting' : current)
      }
    }
    const end = ({ code }) => { if (code === activeCode) setEnded(true) }
    const showParticipants = ({ code, participants }) => {
      if (code === activeCode) setParticipants(participants)
    }
    const popReaction = ({ code, nickname, reaction = 'clap' }) => {
      if (code !== activeCode) return
      const choice = POLL_REACTIONS.find(({ id }) => id === reaction)
      if (!choice) return
      setReactions(({ total, pops }) => ({
        total: total + 1,
        pops: [...pops.slice(-19), { id: total + 1, nickname, emoji: choice.emoji }],
      }))
    }
    s.on('poll-update', update)
    s.on('poll-ended', end)
    s.on('poll-participants', showParticipants)
    s.on('poll-reaction', popReaction)
    return () => {
      s.off('poll-update', update)
      s.off('poll-ended', end)
      s.off('poll-participants', showParticipants)
      s.off('poll-reaction', popReaction)
    }
  }, [activeCode])

  useEffect(() => {
    if (mode !== 'joining') return
    return joinByCode('join-poll', joinCode, result => {
      if (result?.success) {
        const { question, options, votes, voted, total, nickname } = result
        replaceSearchParam('poll', joinCode.trim().toUpperCase())
        setPollData({ question, options, votes, total: total || 0 })
        setNickname(nickname)
        setNicknameDraft(nickname)
        setMode(voted ? 'voted' : 'voting')
      } else {
        setError(result?.error || 'Poll not found')
        setMode('join')
      }
    })
  }, [mode, joinCode])

  const createPoll = () => {
    const opts = options.map(o => o.trim()).filter(Boolean)
    if (!question.trim() || opts.length < 2) return setError('Add a question and at least 2 options.')
    setLoading(true); setError('')
    getSocket().emit('create-poll', { question: question.trim(), options: opts }, ({ success, code, error: e }) => {
      setLoading(false)
      if (success) {
        setPollCode(code)
        setPollData({ question: question.trim(), options: opts, votes: new Array(opts.length).fill(0), total: 0 })
        setParticipants([])
        setReactions({ total: 0, pops: [] })
        setEnded(false)
        setMode('hosting')
      } else setError(e || 'Failed to create poll')
    })
  }

  const joinPoll = () => {
    if (!joinCode.trim()) return setError('Enter a poll code.')
    setError('')
    setMode('joining')
  }

  const submitVote = idx => {
    getSocket().emit('submit-vote', { code: joinCode.toUpperCase(), optionIndex: idx }, ({ success, error: e }) => {
      if (success) setMode('voted')
      else setError(e || 'Could not submit vote')
    })
  }

  const saveNickname = event => {
    event.preventDefault()
    if (savingNickname || nicknameDraft === nickname) return
    setSavingNickname(true)
    setNicknameError('')
    getSocket().timeout(8000).emit('set-poll-nickname', { code: joinCode, nickname: nicknameDraft }, (err, result) => {
      setSavingNickname(false)
      if (!err && result?.success) {
        setNickname(result.nickname)
        setNicknameDraft(result.nickname)
      } else setNicknameError(result?.error || 'Could not save your nickname. Try again.')
    })
  }

  const sendReaction = reaction => {
    const socket = getSocket()
    if (socket.connected) socket.emit('react-to-poll', { code: joinCode, reaction })
  }

  const participantControls = !ended && (
    <Panel className="mt-4 space-y-4">
      <form onSubmit={saveNickname}>
        <label htmlFor="poll-nickname" className="mb-1 block text-sm font-semibold">Nickname</label>
        <div className="flex items-center gap-2">
          <input id="poll-nickname" className="tool-input min-w-0" value={nicknameDraft} maxLength={30}
            onChange={event => setNicknameDraft(event.target.value)} disabled={savingNickname}
            aria-describedby="poll-nickname-help" />
          <Button type="submit" variant="secondary" disabled={savingNickname || nicknameDraft === nickname}>Save</Button>
        </div>
        <p id="poll-nickname-help" className="mt-1 text-xs text-muted">Shown on the host screen.</p>
        {nicknameError && <p role="alert" className="mt-1 text-sm text-danger">{nicknameError}</p>}
      </form>
      <div role="group" aria-label="Reactions" className="grid grid-cols-3 gap-2">
        {POLL_REACTIONS.map(({ id, emoji, label }) => (
          <Button key={id} variant="secondary" size="sm" onClick={() => sendReaction(id)}
            className="flex-col gap-0.5 touch-manipulation motion-safe:active:scale-[.98]">
            <span aria-hidden="true" className="text-lg leading-tight">{emoji}</span>
            {label}
          </Button>
        ))}
      </div>
    </Panel>
  )

  const resetPoll = () => { getSocket().emit('reset-poll', { code: pollCode }); setEnded(false) }
  const endPoll = () => getSocket().emit('end-poll', { code: pollCode })
  useEffect(() => {
    if (pollCode) return () => getSocket().emit('end-poll', { code: pollCode })
  }, [pollCode])

  if (mode === 'joining') return <JoiningSession title="Live Poll" message="Opening the poll…" onBack={onBack} />

  if (mode === 'landing') return (
    <div className="min-h-screen flex flex-col items-center py-10 px-4">
      <div className="w-full max-w-sm">
        <BackBtn onBack={onBack} />
        <ToolHeading>Live Poll</ToolHeading>
        <div className="space-y-3">
          <PageLink href={pagePaths['poll-create']} onNavigate={onNavigate} className="tool-button tool-button--primary w-full px-6 py-3 text-lg">🗳️ Create a Poll (Host)</PageLink>
          <PageLink href={pagePaths['poll-join']} onNavigate={onNavigate} className="tool-button tool-button--secondary w-full px-6 py-3 text-lg">📊 Join a Poll (Vote)</PageLink>
        </div>
      </div>
    </div>
  )

  if (mode === 'host-setup') return (
    <div className="min-h-screen flex flex-col items-center py-10 px-4">
      <div className="w-full max-w-sm">
        <BackBtn onBack={onBack} />
        <ToolHeading>Live Poll</ToolHeading>
        <Panel>
          <h2 className="text-ink font-bold mb-4">Create Poll</h2>
          <input value={question} onChange={e => setQuestion(e.target.value)} placeholder="Your question…"
            className="w-full bg-soft border border-line rounded-xl px-4 py-2.5 text-ink placeholder:text-muted mb-4 focus:border-accent" />
          <div className="mb-2 flex items-center justify-between gap-2 text-xs text-muted">
            <p className="uppercase tracking-widest">Answer Options</p>
            <p className="tabular-nums" aria-live="polite">{options.length} of {maxOptions}</p>
          </div>
          {options.map((o, i) => (
            <div key={i} className="flex gap-2 mb-2">
              <input value={o} onChange={e => { const a=[...options]; a[i]=e.target.value; setOptions(a) }} placeholder={`Option ${i+1}`}
                className="min-w-0 flex-1 bg-soft border border-line rounded-xl px-3 py-2 text-ink placeholder:text-muted focus:border-accent text-sm" />
              {options.length > 2 && <button type="button" aria-label={`Remove option ${i+1}`}
                onClick={() => setOptions(options.filter((_,j)=>j!==i))} className="text-muted hover:text-danger text-xl px-2">×</button>}
            </div>
          ))}
          <button type="button" disabled={options.length >= maxOptions}
            onClick={() => setOptions(current => current.length < maxOptions ? [...current, ''] : current)}
            className="mb-4 block text-sm text-accent disabled:opacity-50">+ Add option</button>
          {error && <p className="text-danger text-sm mb-3">{error}</p>}
          <Button onClick={createPoll} disabled={loading} className="w-full mt-1">
            {loading ? <Spinner /> : '🚀 Start Poll'}
          </Button>
        </Panel>
      </div>
    </div>
  )

  if (mode === 'hosting' && pollData) return (
    <div className="min-h-screen flex flex-col items-center py-10 px-4">
      <div className="w-full max-w-md">
        <BackBtn onBack={onBack} />
        <ToolHeading>Live Poll</ToolHeading>
        <Panel className="mb-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-semibold">Live reactions</h2>
            <span className="text-sm tabular-nums text-muted">{reactions.total} {reactions.total === 1 ? 'reaction' : 'reactions'}</span>
          </div>
        </Panel>
        <div className="pointer-events-none fixed inset-0 z-20 overflow-hidden" aria-hidden="true">
          {reactions.pops.map(({ id, nickname, emoji }) => {
            const lane = Math.floor((id - 1) / 2) % 4
            return (
              <div key={id} className="poll-reaction-flight" data-side={id % 2 ? 'left' : 'right'}
                style={{ '--reaction-lane': lane, '--reaction-height': 0.76 + lane * 0.08 }}
                onAnimationEnd={event => {
                  if (event.target === event.currentTarget) {
                    setReactions(current => ({ ...current, pops: current.pops.filter(pop => pop.id !== id) }))
                  }
                }}>
                <span className="poll-reaction-bubble">{emoji}</span>
                <span className="line-clamp-2 max-w-full break-words rounded-xl bg-surface px-2 py-0.5 text-center text-xs font-semibold text-ink shadow-sm">
                  {nickname}
                </span>
              </div>
            )
          })}
        </div>
        {!ended && <SessionInvite activity="poll" code={pollCode} codeLabel="Poll code" instruction="Scan to vote" />}
        <Panel className="mb-4">
          <p className="text-ink font-semibold mb-1">{pollData.question}</p>
          <p className="text-muted text-xs mb-4">{pollData.total} vote{pollData.total!==1?'s':''} · {ended ? 'Poll ended' : 'Live'}</p>
          {pollData.options.map((opt,i) => (
            <div key={i} className="mb-3">
              <div className="flex justify-between text-sm mb-1">
                <span className="text-muted">{opt}</span>
                <span className="text-muted">{pollData.votes[i]} ({pollData.total>0?Math.round(pollData.votes[i]/pollData.total*100):0}%)</span>
              </div>
              <div className="h-3 rounded-full bg-soft overflow-hidden">
                <div className="h-full rounded-full transition-all duration-500"
                  style={{width:`${pollData.total>0?pollData.votes[i]/pollData.total*100:0}%`,background:pollColor(i)}} />
              </div>
            </div>
          ))}
        </Panel>
        <Panel className="mb-4">
          <h2 className="font-semibold">Participants <span className="text-sm tabular-nums text-muted">({participants.length})</span></h2>
          {participants.length ? (
            <ul className="mt-3 flex max-h-32 flex-wrap gap-2 overflow-auto">
              {participants.map(({ id, nickname }) => (
                <li key={id} className="max-w-full break-words rounded-lg bg-soft px-2 py-1 text-sm text-ink">{nickname}</li>
              ))}
            </ul>
          ) : <p className="mt-1 text-sm text-muted">Waiting for participants to join…</p>}
        </Panel>
        <div className="flex gap-3">
          <Button onClick={resetPoll} variant="secondary" className="flex-1">↩ Reset Votes</Button>
          <Button onClick={endPoll} variant="danger" className="flex-1" disabled={ended}>🔒 End Poll</Button>
        </div>
      </div>
    </div>
  )

  if (mode === 'join') return (
    <div className="min-h-screen flex flex-col items-center py-10 px-4">
      <div className="w-full max-w-sm">
        <BackBtn onBack={onBack} />
        <ToolHeading>Join a Poll</ToolHeading>
        <Panel>
          <label htmlFor="poll-join-code" className="mb-1 block text-sm font-semibold">Poll code</label>
          <input id="poll-join-code" value={joinCode} onChange={e => setJoinCode(e.target.value.toUpperCase())} maxLength={4}
            autoCapitalize="characters" className="tool-input mb-4 font-mono tracking-widest uppercase" />
          {error && <p role="alert" className="text-danger text-sm mb-3">{error}</p>}
          <Button onClick={joinPoll} className="w-full">Join →</Button>
        </Panel>
      </div>
    </div>
  )

  if (mode === 'voting' && pollData) return (
    <div className="min-h-screen flex flex-col items-center py-10 px-4">
      <div className="w-full max-w-sm">
        <ToolHeading>Live Poll</ToolHeading>
        <Panel>
          <p className="text-ink font-bold text-lg mb-5">{pollData.question}</p>
          {(error || ended) && <p role="alert" className="text-danger text-sm mb-3">{ended ? 'Poll has ended.' : error}</p>}
          <div className="space-y-3">
            {pollData.options.map((opt,i) => (
              <button key={i} onClick={() => submitVote(i)} disabled={ended}
                className="w-full py-3 px-4 rounded-xl border border-line bg-soft hover:bg-soft text-ink text-left transition-all hover:border-accent/30">
                <span className="w-6 h-6 rounded-full inline-flex items-center justify-center text-xs font-bold mr-3 text-ink" style={{background:pollColor(i)}}>{i+1}</span>
                {opt}
              </button>
            ))}
          </div>
        </Panel>
        {participantControls}
      </div>
    </div>
  )

  if ((mode === 'voted') && pollData) return (
    <div className="min-h-screen flex flex-col items-center py-10 px-4">
      <div className="w-full max-w-sm">
        <ToolHeading>Live Poll</ToolHeading>
        <Panel className="mb-4 text-center border-success/30">
          <p className="text-success text-2xl font-black">✓ Vote cast!</p>
          <p className="text-muted text-sm mt-1">{ended ? 'Poll has ended.' : 'Watch live results below'}</p>
        </Panel>
        <Panel>
          <p className="text-ink font-semibold mb-1">{pollData.question}</p>
          <p className="text-muted text-xs mb-4">{pollData.total} vote{pollData.total!==1?'s':''}</p>
          {pollData.options.map((opt,i) => (
            <div key={i} className="mb-3">
              <div className="flex justify-between text-sm mb-1">
                <span className="text-muted">{opt}</span>
                <span className="text-muted">{pollData.total>0?Math.round(pollData.votes[i]/pollData.total*100):0}%</span>
              </div>
              <div className="h-2.5 rounded-full bg-soft overflow-hidden">
                <div className="h-full rounded-full transition-all duration-500"
                  style={{width:`${pollData.total>0?pollData.votes[i]/pollData.total*100:0}%`,background:pollColor(i)}} />
              </div>
            </div>
          ))}
        </Panel>
        {participantControls}
      </div>
    </div>
  )

  return null
}

// ─── Team Scoreboard ──────────────────────────────────────────────────────────
function ScoreboardScreen({ onBack, onNavigate, initialMode = 'landing', initialCode = '' }) {
  const [mode, setMode] = useState(initialCode ? 'joining' : initialMode)
  const [teamInputs, setTeamInputs] = useState(['','','',''])
  const [sbCode, setSbCode] = useState('')
  const [teams, setTeams] = useState([])
  const [joinCode, setJoinCode] = useState(initialCode)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    const s = getSocket()
    s.on('scoreboard-update', ({ teams: t }) => setTeams([...t]))
    return () => s.off('scoreboard-update')
  }, [])

  useEffect(() => {
    if (mode !== 'joining') return
    return joinByCode('join-scoreboard', joinCode, result => {
      if (result?.success) {
        replaceSearchParam('scoreboard', joinCode.trim().toUpperCase())
        setTeams(result.teams)
        setMode('watching')
      } else {
        setError(result?.error || 'Scoreboard not found')
        setMode('join')
      }
    })
  }, [mode, joinCode])

  const createSb = () => {
    const valid = teamInputs.map(t => t.trim()).filter(Boolean)
    if (valid.length < 2) return setError('Add at least 2 teams.')
    setLoading(true); setError('')
    getSocket().emit('create-scoreboard', { teams: valid }, ({ success, code, teams: t, error: e }) => {
      setLoading(false)
      if (success) { setSbCode(code); setTeams(t); setMode('hosting') }
      else setError(e || 'Failed')
    })
  }

  const joinSb = () => {
    if (!joinCode.trim()) return setError('Enter a scoreboard code.')
    setError('')
    setMode('joining')
  }

  const updateScore = (idx, delta) => getSocket().emit('update-score', { code: sbCode, teamIndex: idx, delta })
  const resetSb = () => getSocket().emit('reset-scoreboard', { code: sbCode })

  const sorted = [...teams].map((t,i) => ({...t,origIdx:i})).sort((a,b) => b.score - a.score)
  const rankColor = r => ['text-warning','text-muted','text-warning'][r] || 'text-muted'
  const rankBadge = r => ['🥇','🥈','🥉'][r] || `#${r+1}`

  if (mode === 'joining') return <JoiningSession title="Team Scoreboard" message="Opening the live scoreboard…" onBack={onBack} />

  if (mode === 'landing') return (
    <div className="min-h-screen flex flex-col items-center py-10 px-4">
      <div className="w-full max-w-sm">
        <BackBtn onBack={onBack} />
        <ToolHeading>Team Scoreboard</ToolHeading>
        <div className="space-y-3">
          <PageLink href={pagePaths['scoreboard-create']} onNavigate={onNavigate} className="tool-button tool-button--primary w-full px-6 py-3 text-lg">🏆 Create Scoreboard (Host)</PageLink>
          <PageLink href={pagePaths['scoreboard-watch']} onNavigate={onNavigate} className="tool-button tool-button--secondary w-full px-6 py-3 text-lg">👁️ Watch Live</PageLink>
        </div>
      </div>
    </div>
  )

  if (mode === 'host-setup') return (
    <div className="min-h-screen flex flex-col items-center py-10 px-4">
      <div className="w-full max-w-sm">
        <BackBtn onBack={onBack} />
        <ToolHeading>Team Scoreboard</ToolHeading>
        <Panel>
          <h2 className="text-ink font-bold mb-4">Team Names</h2>
          {teamInputs.map((t,i) => (
            <div key={i} className="flex gap-2 mb-2">
              <input value={t} onChange={e => { const a=[...teamInputs]; a[i]=e.target.value; setTeamInputs(a) }} placeholder={`Team ${i+1}`}
                className="flex-1 bg-soft border border-line rounded-xl px-3 py-2 text-ink placeholder:text-muted focus:border-accent text-sm" />
              {teamInputs.length > 2 && <button onClick={() => setTeamInputs(teamInputs.filter((_,j)=>j!==i))} className="text-muted hover:text-danger text-xl px-1">×</button>}
            </div>
          ))}
          {teamInputs.length < 8 && <button onClick={() => setTeamInputs([...teamInputs,''])} className="text-accent text-sm hover:text-accent mb-4 block">+ Add team</button>}
          {error && <p className="text-danger text-sm mb-3">{error}</p>}
          <Button onClick={createSb} disabled={loading} className="w-full mt-2">
            {loading ? <Spinner /> : '🚀 Start Scoreboard'}
          </Button>
        </Panel>
      </div>
    </div>
  )

  if (mode === 'hosting') return (
    <div className="min-h-screen flex flex-col items-center py-10 px-4">
      <div className="w-full max-w-md">
        <BackBtn onBack={onBack} />
        <ToolHeading>Team Scoreboard</ToolHeading>
        <SessionInvite activity="scoreboard" code={sbCode} codeLabel="Scoreboard code" instruction="Scan to watch the scores" />
        <div className="space-y-2 mb-4">
          {sorted.map((team, rank) => (
            <Panel key={team.origIdx} className={`flex items-center gap-3 py-3 ${rank===0?'border-warning/20':''}`}>
              <span className={`text-xl font-black w-8 text-center ${rankColor(rank)}`}>{rankBadge(rank)}</span>
              <span className="text-ink font-semibold flex-1 truncate">{team.name}</span>
              <div className="flex items-center gap-1.5">
                <button onClick={() => updateScore(team.origIdx,-1)} className="w-8 h-8 rounded-lg bg-soft text-muted hover:bg-danger/20 hover:text-danger font-bold text-lg transition-all">−</button>
                <span className="text-ink font-black text-2xl w-12 text-center tabular-nums">{team.score}</span>
                <button onClick={() => updateScore(team.origIdx,1)} className="w-8 h-8 rounded-lg bg-soft text-muted hover:bg-success/20 hover:text-success font-bold text-lg transition-all">+</button>
                <button onClick={() => updateScore(team.origIdx,5)} className="px-2 h-8 rounded-lg bg-soft text-muted hover:bg-success/20 hover:text-success text-xs font-bold transition-all">+5</button>
              </div>
            </Panel>
          ))}
        </div>
        <Button onClick={resetSb} variant="secondary" className="w-full">↩ Reset All Scores</Button>
      </div>
    </div>
  )

  if (mode === 'join') return (
    <div className="min-h-screen flex flex-col items-center py-10 px-4">
      <div className="w-full max-w-sm">
        <BackBtn onBack={onBack} />
        <ToolHeading>Watch Scoreboard</ToolHeading>
        <Panel>
          <label htmlFor="scoreboard-join-code" className="mb-1 block text-sm font-semibold">Scoreboard code</label>
          <input id="scoreboard-join-code" value={joinCode} onChange={e => setJoinCode(e.target.value.toUpperCase())} maxLength={4}
            autoCapitalize="characters" className="tool-input mb-4 font-mono tracking-widest uppercase" />
          {error && <p role="alert" className="text-danger text-sm mb-3">{error}</p>}
          <Button onClick={joinSb} className="w-full">Watch →</Button>
        </Panel>
      </div>
    </div>
  )

  if (mode === 'watching') return (
    <div className="min-h-screen flex flex-col items-center py-10 px-4">
      <div className="w-full max-w-sm">
        <ToolHeading>Team Scoreboard</ToolHeading>
        <p className="text-muted text-xs text-center mb-4 uppercase tracking-widest">Live Scoreboard</p>
        <div className="space-y-2">
          {sorted.map((team,rank) => (
            <Panel key={team.origIdx} className={`flex items-center gap-3 ${rank===0?'border-warning/20':''}`}>
              <span className={`text-xl font-black w-8 text-center ${rankColor(rank)}`}>{rankBadge(rank)}</span>
              <span className="text-ink font-semibold flex-1">{team.name}</span>
              <span className="text-ink font-black text-2xl tabular-nums">{team.score}</span>
            </Panel>
          ))}
        </div>
      </div>
    </div>
  )

  return null
}

// ─── Spin the Wheel ───────────────────────────────────────────────────────────
function SpinWheelScreen({ onBack }) {
  const [items, setItems] = useLocalStorage('cmkl_wheel_items', ['Team A','Team B','Team C','Team D'])
  const [newItem, setNewItem] = useState('')
  const [spinning, setSpinning] = useState(false)
  const [winner, setWinner] = useState(null)
  const canvasRef = useRef(null)
  const rotRef = useRef(0)
  const rafRef = useRef(null)

  const draw = useCallback((angle) => {
    const canvas = canvasRef.current
    if (!canvas || !items.length) return
    const ctx = canvas.getContext('2d')
    const W = canvas.width, H = canvas.height, cx = W/2, cy = H/2
    const r = Math.min(cx, cy) - 22
    const n = items.length, arc = (2*Math.PI)/n
    ctx.clearRect(0,0,W,H)
    items.forEach((item,i) => {
      const s = angle+i*arc, e = s+arc
      ctx.beginPath(); ctx.moveTo(cx,cy); ctx.arc(cx,cy,r,s,e); ctx.closePath()
      ctx.fillStyle = WHEEL_COLORS[i%WHEEL_COLORS.length]; ctx.fill()
      ctx.strokeStyle='#0a0f1e'; ctx.lineWidth=2; ctx.stroke()
      ctx.save(); ctx.translate(cx,cy); ctx.rotate(s+arc/2)
      ctx.textAlign='right'; ctx.fillStyle='#fff'
      ctx.font=`bold ${Math.min(15,Math.max(9,Math.floor(260/n)))}px sans-serif`
      ctx.fillText(item.length>14?item.slice(0,14)+'…':item, r-10, 5); ctx.restore()
    })
    ctx.beginPath(); ctx.arc(cx,cy,16,0,2*Math.PI)
    ctx.fillStyle='#0a0f1e'; ctx.fill()
    ctx.strokeStyle='#475569'; ctx.lineWidth=2; ctx.stroke()
    // Pointer at top
    ctx.beginPath()
    ctx.moveTo(cx-12, cy-r-8); ctx.lineTo(cx+12, cy-r-8); ctx.lineTo(cx, cy-r+6)
    ctx.closePath(); ctx.fillStyle='#fbbf24'; ctx.fill()
  }, [items])

  useEffect(() => { draw(rotRef.current) }, [items, draw])

  const spin = () => {
    if (spinning || items.length < 2) return
    setSpinning(true); setWinner(null)
    const n = items.length, arc = (2*Math.PI)/n
    const winnerIdx = Math.floor(Math.random()*n)
    const targetTheta = -Math.PI/2 - (winnerIdx+0.5)*arc
    const current = rotRef.current
    const diff = ((targetTheta-current)%(2*Math.PI)+2*Math.PI)%(2*Math.PI)
    const final = current + (5+Math.floor(Math.random()*4))*2*Math.PI + diff
    const duration = 4000+Math.random()*1500
    const t0 = performance.now()
    const animate = now => {
      const t = Math.min((now-t0)/duration,1)
      const ease = 1-Math.pow(1-t,4)
      const cur = current+(final-current)*ease
      rotRef.current=cur; draw(cur)
      if (t<1) { rafRef.current=requestAnimationFrame(animate) }
      else { rotRef.current=final; setWinner(items[winnerIdx]); setSpinning(false) }
    }
    rafRef.current=requestAnimationFrame(animate)
  }

  useEffect(() => () => cancelAnimationFrame(rafRef.current), [])

  const addItem = () => {
    const v = newItem.trim()
    if (v) { setItems([...items,v]); setNewItem('') }
  }

  return (
    <div className="min-h-screen flex flex-col items-center py-10 px-4">
      <div className="w-full max-w-md">
        <BackBtn onBack={onBack} />
        <ToolHeading>Spin the Wheel</ToolHeading>
        <div className="flex justify-center mb-4">
          <canvas ref={canvasRef} width={300} height={300} className="rounded-full shadow-2xl  cursor-pointer" onClick={spin} />
        </div>
        {winner && (
          <Panel className="mb-4 text-center border-warning/30">
            <EmojiParticles emojis={['🎉','⭐','🎊','🏆']} />
            <p className="text-warning text-xs uppercase tracking-widest mb-1">Winner!</p>
            <p className="text-ink text-3xl font-black">{winner}</p>
          </Panel>
        )}
        <Button onClick={spin} disabled={spinning||items.length<2} className="w-full mb-4" size="lg">
          {spinning ? '🎡 Spinning…' : '🎡 Spin!'}
        </Button>
        <Panel>
          <p className="text-muted text-xs uppercase tracking-widest mb-3">Wheel Items ({items.length})</p>
          <div className="flex flex-wrap gap-2 mb-3">
            {items.map((item,i) => (
              <span key={i} className="flex items-center gap-1 px-2.5 py-1 rounded-full text-sm border border-line bg-soft">
                <span className="w-2 h-2 rounded-full flex-shrink-0" style={{background:WHEEL_COLORS[i%WHEEL_COLORS.length]}} />
                <span className="text-muted">{item}</span>
                <button onClick={() => setItems(items.filter((_,j)=>j!==i))} className="text-muted hover:text-danger text-xs ml-0.5">×</button>
              </span>
            ))}
          </div>
          <div className="flex gap-2">
            <input value={newItem} onChange={e => setNewItem(e.target.value)} placeholder="Add item…"
              className="flex-1 bg-soft border border-line rounded-xl px-3 py-2 text-ink placeholder:text-muted focus:border-accent text-sm"
              onKeyDown={e => e.key==='Enter' && addItem()} />
            <Button onClick={addItem} size="sm">Add</Button>
          </div>
        </Panel>
      </div>
    </div>
  )
}

// ─── Icebreaker ───────────────────────────────────────────────────────────────
function IcebreakerScreen({ onBack }) {
  const [cat, setCat] = useState('All')
  const [idx, setIdx] = useState(0)
  const [flipped, setFlipped] = useState(false)
  const [used, setUsed] = useState([])
  const [customQs, setCustomQs] = useLocalStorage('cmkl_icebreaker_custom', [])
  const [newQ, setNewQ] = useState('')

  const allCats = ['All', ...Array.from(new Set(QUESTIONS.map(q => q.cat)))]
  const pool = [...QUESTIONS, ...customQs.map(q => ({q, cat:'✏️ Custom'}))].filter(q => cat==='All'||q.cat===cat)
  const remaining = pool.filter((_,i) => !used.includes(i))
  const current = remaining.length>0 ? remaining[idx%remaining.length] : null

  const next = () => {
    if (!current) return
    const poolIdx = pool.indexOf(current)
    setUsed(u=>[...u,poolIdx]); setFlipped(false); setIdx(i=>i+1)
  }
  const reset = () => { setUsed([]); setIdx(0); setFlipped(false) }

  return (
    <div className="min-h-screen flex flex-col items-center py-10 px-4">
      <div className="w-full max-w-sm">
        <BackBtn onBack={onBack} />
        <ToolHeading>Icebreaker</ToolHeading>
        <div className="flex gap-1.5 flex-wrap mb-4">
          {allCats.map(c => (
            <button key={c} onClick={() => {setCat(c);setIdx(0);setFlipped(false)}}
              className={`px-3 py-1 rounded-full text-xs font-medium transition-all ${cat===c?'bg-accent text-on-accent':'bg-soft text-muted hover:bg-soft'}`}>
              {c}
            </button>
          ))}
        </div>
        {current ? (
          <Panel className="mb-4 min-h-44 flex flex-col items-center justify-center text-center cursor-pointer select-none" onClick={() => setFlipped(true)}>
            {flipped
              ? <p className="text-ink text-xl font-semibold leading-relaxed px-2">{current.q}</p>
              : <div className="flex flex-col items-center gap-3">
                  <div className="text-5xl">🃏</div>
                  <p className="text-muted text-sm">Tap to reveal</p>
                  <span className="text-xs px-3 py-1 rounded-full bg-soft text-muted">{current.cat}</span>
                </div>}
          </Panel>
        ) : (
          <Panel className="mb-4 text-center min-h-44 flex flex-col items-center justify-center">
            <p className="text-4xl mb-3">🎉</p>
            <p className="text-muted text-sm">All questions used!</p>
            <Button onClick={reset} variant="secondary" size="sm" className="mt-3">Reset</Button>
          </Panel>
        )}
        <p className="text-muted text-xs text-center mb-4">{remaining.length} remaining · {used.length} shown</p>
        <div className="flex gap-3 mb-6">
          <Button onClick={next} disabled={!current} className="flex-1">Next Question →</Button>
          <Button onClick={reset} variant="ghost" size="md" title="Reset">↩</Button>
        </div>
        <Panel>
          <p className="text-muted text-xs uppercase tracking-widest mb-2">Add Custom Question</p>
          <div className="flex gap-2">
            <input value={newQ} onChange={e=>setNewQ(e.target.value)} placeholder="Your question…"
              className="flex-1 bg-soft border border-line rounded-xl px-3 py-2 text-ink placeholder:text-muted focus:border-accent text-sm"
              onKeyDown={e => { if(e.key==='Enter'&&newQ.trim()){setCustomQs([...customQs,newQ.trim()]);setNewQ('')} }} />
            <Button size="sm" onClick={() => {if(newQ.trim()){setCustomQs([...customQs,newQ.trim()]);setNewQ('')}}}>Add</Button>
          </div>
          {customQs.length>0 && (
            <div className="mt-3 space-y-1.5">
              {customQs.map((q,i) => (
                <div key={i} className="flex items-start gap-2 text-xs text-muted">
                  <span className="flex-1 leading-relaxed">• {q}</span>
                  <button onClick={() => setCustomQs(customQs.filter((_,j)=>j!==i))} className="text-muted hover:text-danger flex-shrink-0 mt-0.5">×</button>
                </div>
              ))}
            </div>
          )}
        </Panel>
      </div>
    </div>
  )
}

// ─── Seating Planner ─────────────────────────────────────────────────────────
function SeatingScreen({ onBack }) {
  const [names, setNames] = useState('')
  const [numTables, setNumTables] = useState(4)
  const [seatsPerTable, setSeatsPerTable] = useState(5)
  const [tables, setTables] = useState(null)
  const [error, setError] = useState('')

  const assign = () => {
    const parsed = names.split(/[\n,]+/).map(n=>n.trim()).filter(Boolean)
    if (parsed.length < 2) return setError('Enter at least 2 names.')
    const maxSeats = numTables * seatsPerTable
    if (parsed.length > maxSeats) return setError(`Only ${maxSeats} total seats (${numTables} tables x ${seatsPerTable}). Increase tables or seats.`)
    setError('')
    const shuffled = [...parsed].sort(()=>Math.random()-0.5)
    const result = Array.from({length:numTables},(_,i)=>({label:`Table ${i+1}`,members:[]}))
    shuffled.forEach((name,i) => result[i%numTables].members.push(name))
    setTables(result)
  }

  return (
    <div className="min-h-screen flex flex-col items-center py-10 px-4">
      <div className="w-full max-w-2xl">
        <BackBtn onBack={onBack} />
        <ToolHeading>Seating Planner</ToolHeading>
        {!tables ? (
          <div className="max-w-md mx-auto">
            <Panel>
              <h2 className="text-ink font-bold mb-4">Seating Planner</h2>
              <p className="text-muted text-xs uppercase tracking-widest mb-1">Names (one per line or comma-separated)</p>
              <textarea value={names} onChange={e=>setNames(e.target.value)} rows={8} placeholder={"Alice\nBob\nCarlie\n(paste your list here)"}
                className="w-full bg-soft border border-line rounded-xl px-4 py-3 text-ink placeholder:text-muted mb-4 focus:border-accent text-sm resize-none" />
              <div className="flex gap-4 mb-5">
                <div className="flex-1">
                  <label className="text-muted text-xs uppercase tracking-widest block mb-2">Tables</label>
                  <div className="flex gap-1.5 flex-wrap">
                    {[2,3,4,5,6,8,10].map(n=>(
                      <button key={n} onClick={()=>setNumTables(n)}
                        className={`w-9 h-9 rounded-lg text-sm font-bold transition-all ${numTables===n?'bg-accent text-on-accent':'bg-soft text-muted hover:bg-soft'}`}>{n}</button>
                    ))}
                  </div>
                </div>
                <div className="flex-1">
                  <label className="text-muted text-xs uppercase tracking-widest block mb-2">Seats / table</label>
                  <div className="flex gap-1.5 flex-wrap">
                    {[2,3,4,5,6,8,10].map(n=>(
                      <button key={n} onClick={()=>setSeatsPerTable(n)}
                        className={`w-9 h-9 rounded-lg text-sm font-bold transition-all ${seatsPerTable===n?'bg-accent text-on-accent':'bg-soft text-muted hover:bg-soft'}`}>{n}</button>
                    ))}
                  </div>
                </div>
              </div>
              {error && <p className="text-danger text-sm mb-3">{error}</p>}
              <Button onClick={assign} className="w-full">Assign Seats</Button>
            </Panel>
          </div>
        ) : (
          <>
            <EmojiParticles emojis={['chair','tada','sparkles','confetti']} />
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 mb-5">
              {tables.map((table,ti) => (
                <Panel key={ti}>
                  <p className="text-muted text-xs font-semibold uppercase tracking-wider mb-2">{table.label}</p>
                  <div className="space-y-1.5">
                    {table.members.map((m,mi) => (
                      <div key={mi} className="flex items-center gap-2 text-sm">
                        <span className="text-muted text-xs w-4 text-right">{mi+1}</span>
                        <span className="text-muted">{m}</span>
                      </div>
                    ))}
                    {Array.from({length:seatsPerTable-table.members.length}).map((_,ei) => (
                      <div key={`e${ei}`} className="h-5 rounded border border-dashed border-line" />
                    ))}
                  </div>
                </Panel>
              ))}
            </div>
            <div className="flex gap-3 max-w-sm mx-auto">
              <Button onClick={assign} className="flex-1">Re-randomize</Button>
              <Button onClick={()=>setTables(null)} variant="secondary" className="flex-1">Edit</Button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}

// ─── Lucky Draw ───────────────────────────────────────────────────────────────
function LuckyDrawScreen({ onBack }) {
  const [participants, setParticipants] = useLocalStorage('cmkl_ld_participants', [])
  const [prizes, setPrizes] = useLocalStorage('cmkl_ld_prizes', [])
  const [phase, setPhase] = useState('setup')
  const [results, setResults] = useState([])
  const [drawingName, setDrawingName] = useState('')
  const [currentPrizeIdx, setCurrentPrizeIdx] = useState(0)
  const [nameInput, setNameInput] = useState('')
  const [bulkInput, setBulkInput] = useState('')
  const [prizeName, setPrizeName] = useState('')
  const [prizeAmount, setPrizeAmount] = useState(1)
  const [prizeEmoji, setPrizeEmoji] = useState('gift')
  const [activeTab, setActiveTab] = useState('participants')
  const intervalRef  = useRef(null)
  const cancelledRef = useRef(false)
  const poolRef      = useRef([])
  const queueRef     = useRef([])
  const prizeIdxRef  = useRef(0)
  const existingRef  = useRef([])

  const buildPrizeQueue = plist => {
    const q = []
    plist.forEach(p => { for (let i=0;i<(p.amount||1);i++) q.push(p) })
    return q
  }

  const startDraw = () => {
    const q = buildPrizeQueue(prizes)
    if (!q.length || !participants.length) return
    cancelledRef.current = false
    setResults([]); setCurrentPrizeIdx(0)
    doDraw([...participants], q, 0, [])
  }

  const doDraw = (pool, queue, idx, existing) => {
    if (cancelledRef.current) return
    if (idx>=queue.length || pool.length===0) { setPhase('result'); return }
    poolRef.current=pool; queueRef.current=queue; prizeIdxRef.current=idx; existingRef.current=existing
    setPhase('drawing'); setCurrentPrizeIdx(idx)
    let tick=0
    intervalRef.current = setInterval(()=>{
      setDrawingName(pool[Math.floor(Math.random()*pool.length)]); tick++
      if (tick>=15) {
        clearInterval(intervalRef.current)
        const wi=Math.floor(Math.random()*pool.length), winner=pool[wi]
        const newPool=pool.filter((_,i)=>i!==wi), newResults=[...existing,{winner,prize:queue[idx]}]
        setDrawingName(winner); setResults(newResults)
        setTimeout(()=>doDraw(newPool,queue,idx+1,newResults),1800)
      }
    },60)
  }

  const handleSkipAll = () => {
    cancelledRef.current=true; clearInterval(intervalRef.current)
    let pool=[...poolRef.current]
    const queue=queueRef.current, startIdx=prizeIdxRef.current
    let allResults=[...existingRef.current]
    for (let i=startIdx; i<queue.length && pool.length>0; i++) {
      const wi=Math.floor(Math.random()*pool.length)
      allResults=[...allResults,{winner:pool[wi],prize:queue[i]}]
      pool=pool.filter((_,j)=>j!==wi)
    }
    setResults(allResults); setPhase('result')
  }

  const addName = () => { const v=nameInput.trim(); if(v&&!participants.includes(v)){setParticipants([...participants,v]);setNameInput('')} }
  const addBulk = () => {
    const newNames=bulkInput.split(/[\n,]+/).map(n=>n.trim()).filter(n=>n&&!participants.includes(n))
    if(newNames.length){setParticipants([...participants,...newNames]);setBulkInput('')}
  }
  const addPrize = () => {
    if(!prizeName.trim()) return
    setPrizes([...prizes,{name:prizeName.trim(),amount:prizeAmount,emoji:prizeEmoji}]); setPrizeName(''); setPrizeAmount(1)
  }

  return (
    <div className="min-h-screen flex flex-col items-center py-10 px-4">
      <div className="w-full max-w-md">
        <BackBtn onBack={onBack} />
        <ToolHeading>Lucky Draw</ToolHeading>
        {phase==='setup' && (
          <>
            <div className="flex gap-1.5 mb-4">
              {['participants','prizes'].map(t=>(
                <button key={t} onClick={()=>setActiveTab(t)}
                  className={`flex-1 py-2 rounded-xl text-sm font-semibold capitalize transition-all ${activeTab===t?'bg-accent text-on-accent':'bg-soft text-muted hover:bg-soft'}`}>
                  {t} ({t==='participants'?participants.length:prizes.length})
                </button>
              ))}
            </div>
            {activeTab==='participants' && (
              <Panel className="mb-4">
                <div className="flex gap-2 mb-3">
                  <input value={nameInput} onChange={e=>setNameInput(e.target.value)} placeholder="Add name"
                    className="flex-1 bg-soft border border-line rounded-xl px-3 py-2 text-ink placeholder:text-muted focus:border-accent text-sm"
                    onKeyDown={e=>e.key==='Enter'&&addName()} />
                  <Button onClick={addName} size="sm">Add</Button>
                </div>
                <textarea value={bulkInput} onChange={e=>setBulkInput(e.target.value)} rows={3} placeholder="Paste names (comma or newline)"
                  className="w-full bg-soft border border-line rounded-xl px-3 py-2 text-ink placeholder:text-muted mb-2 focus:border-accent text-sm resize-none" />
                <Button onClick={addBulk} variant="secondary" size="sm" className="mb-3">Import Bulk</Button>
                <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto">
                  {participants.map((p,i)=>(
                    <span key={i} className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-soft text-muted text-xs">
                      {p}<button onClick={()=>setParticipants(participants.filter((_,j)=>j!==i))} className="text-muted hover:text-danger ml-0.5">x</button>
                    </span>
                  ))}
                </div>
              </Panel>
            )}
            {activeTab==='prizes' && (
              <Panel className="mb-4">
                <div className="flex gap-2 mb-1">
                  <input value={prizeEmoji} onChange={e=>setPrizeEmoji(e.target.value)} maxLength={2}
                    className="w-12 bg-soft border border-line rounded-xl px-2 py-2 text-center text-lg " />
                  <input value={prizeName} onChange={e=>setPrizeName(e.target.value)} placeholder="Prize name"
                    className="flex-1 bg-soft border border-line rounded-xl px-3 py-2 text-ink placeholder:text-muted focus:border-accent text-sm" />
                  <input type="number" value={prizeAmount} onChange={e=>setPrizeAmount(Math.max(1,parseInt(e.target.value)||1))} min={1}
                    className="w-14 bg-soft border border-line rounded-xl px-2 py-2 text-ink text-center text-sm" />
                  <Button onClick={addPrize} size="sm">Add</Button>
                </div>
                <p className="text-muted text-xs mb-3">Emoji / Name / Qty</p>
                <div className="space-y-1.5 max-h-40 overflow-y-auto">
                  {prizes.map((p,i)=>(
                    <div key={i} className="flex items-center gap-2 text-sm">
                      <span>{p.emoji}</span>
                      <span className="text-muted flex-1">{p.name}</span>
                      <span className="text-muted text-xs">x{p.amount}</span>
                      <button onClick={()=>setPrizes(prizes.filter((_,j)=>j!==i))} className="text-muted hover:text-danger">x</button>
                    </div>
                  ))}
                </div>
              </Panel>
            )}
            <Button onClick={startDraw} disabled={!participants.length||!prizes.length} className="w-full" size="lg">
              Start Lucky Draw!
            </Button>
          </>
        )}
        {phase==='drawing' && (
          <Panel className="text-center py-10">
            <p className="text-muted text-sm mb-1 uppercase tracking-widest">Drawing for</p>
            <p className="text-ink text-xl font-bold mb-6">{queueRef.current[currentPrizeIdx]?.emoji} {queueRef.current[currentPrizeIdx]?.name}</p>
            <div className="text-5xl font-black text-accent animate-pulse min-h-16 mb-6">
              {drawingName}
            </div>
            <Button onClick={handleSkipAll} variant="secondary" size="sm">Skip All</Button>
          </Panel>
        )}
        {phase==='result' && (
          <>
            <EmojiParticles emojis={['tada','confetti','star','trophy']} />
            <div className="space-y-3 mb-5">
              {results.map((r,i)=>(
                <Panel key={i} className="flex items-center gap-3">
                  <span className="text-2xl">{r.prize.emoji}</span>
                  <div className="flex-1">
                    <p className="text-muted text-xs">{r.prize.name}</p>
                    <p className="text-ink font-bold">{r.winner}</p>
                  </div>
                  <span className="text-warning text-xl">trophy</span>
                </Panel>
              ))}
            </div>
            <Button onClick={()=>{setPhase('setup');setResults([])}} variant="secondary" className="w-full">New Draw</Button>
          </>
        )}
      </div>
    </div>
  )
}

// ─── QR Generator ─────────────────────────────────────────────────────────────
function QRGeneratorScreen({ onBack }) {
  const [url, setUrl] = useLocalStorage('cmkl_qr_url', '')
  const [label, setLabel] = useLocalStorage('cmkl_qr_label', '')
  const [size, setSize] = useLocalStorage('cmkl_qr_size', 300)
  const qrSrc = url.trim()
    ? `https://api.qrserver.com/v1/create-qr-code/?size=${size}x${size}&data=${encodeURIComponent(url.trim())}&bgcolor=0a0f1e&color=ffffff&margin=20`
    : null
  return (
    <div className="min-h-screen flex flex-col items-center py-10 px-4">
      <div className="w-full max-w-sm">
        <BackBtn onBack={onBack} />
        <ToolHeading>QR Generator</ToolHeading>
        <Panel className="mb-4">
          <input value={url} onChange={e=>setUrl(e.target.value)} placeholder="https://..."
            className="w-full bg-soft border border-line rounded-xl px-4 py-2.5 text-ink placeholder:text-muted mb-3 focus:border-accent" />
          <input value={label} onChange={e=>setLabel(e.target.value)} placeholder="Label (optional)"
            className="w-full bg-soft border border-line rounded-xl px-4 py-2.5 text-ink placeholder:text-muted mb-3 focus:border-accent text-sm" />
          <div className="flex gap-2">
            {[200,300,400,600].map(s=>(
              <button key={s} onClick={()=>setSize(s)}
                className={`flex-1 py-1.5 rounded-lg text-xs font-bold transition-all ${size===s?'bg-accent text-on-accent':'bg-soft text-muted hover:bg-soft'}`}>
                {s}px
              </button>
            ))}
          </div>
        </Panel>
        {qrSrc && (
          <Panel className="flex flex-col items-center">
            {label && <p className="text-ink font-semibold mb-3">{label}</p>}
            <img src={qrSrc} alt="QR Code" className="rounded-xl" style={{width:Math.min(size,280),height:Math.min(size,280)}} />
            <p className="text-muted text-xs mt-3 text-center break-all">{url}</p>
          </Panel>
        )}
      </div>
    </div>
  )
}

// ─── Root App ─────────────────────────────────────────────────────────────────
function linkedCode(params, activity) {
  const code = params.get(activity)?.trim().toUpperCase() ?? ''
  return /^[A-Z0-9]{4}$/.test(code) ? code : ''
}

export default function App() {
  const [url, setUrl] = useState(() => new URL(window.location.href))
  const screen = pageAt(url.pathname, url.searchParams)
  useEffect(() => {
    const sync = () => setUrl(new URL(window.location.href))
    window.addEventListener('popstate', sync)
    return () => window.removeEventListener('popstate', sync)
  }, [])

  const navigate = (path, replace = false) => {
    if (`${window.location.pathname}${window.location.search}${window.location.hash}` === path) return
    const state = { from: window.location.pathname }
    if (replace) window.history.replaceState(window.history.state, '', path)
    else window.history.pushState(state, '', path)
    setUrl(new URL(window.location.href))
    window.scrollTo(0, 0)
  }
  const backTo = (parent, otherParent = parent) => () => {
    const from = window.history.state?.from
    if (from === parent || from === otherParent) window.history.back()
    else navigate(parent, true)
  }
  const back = backTo(pagePaths.welcome)
  return (
    <div key={url.pathname + url.search}>
      {screen==='welcome'      && <WelcomeScreen onNavigate={navigate} />}
      {screen==='host'         && <HostScreen onBack={back} />}
      {screen==='participant'  && <ParticipantJoinScreen onBack={back} initialCode={linkedCode(url.searchParams, 'group')} />}
      {screen==='timer'        && <TimerScreen onBack={back} />}
      {screen==='poll'         && <PollScreen onBack={back} onNavigate={navigate} />}
      {screen==='poll-create'  && <PollScreen onBack={backTo(pagePaths.poll)} initialMode="host-setup" />}
      {screen==='poll-join'    && <PollScreen onBack={backTo(pagePaths.poll, pagePaths.welcome)} initialMode="join" initialCode={linkedCode(url.searchParams, 'poll')} />}
      {screen==='qna'          && <LiveQuestionsScreen socket={getSocket()} onBack={back} />}
      {screen==='qna-join'     && <LiveQuestionsScreen socket={getSocket()} onBack={back} guestOnly />}
      {screen==='scoreboard'   && <ScoreboardScreen onBack={back} onNavigate={navigate} />}
      {screen==='scoreboard-create' && <ScoreboardScreen onBack={backTo(pagePaths.scoreboard)} initialMode="host-setup" />}
      {screen==='scoreboard-watch' && <ScoreboardScreen onBack={backTo(pagePaths.scoreboard, pagePaths.welcome)} initialMode="join" initialCode={linkedCode(url.searchParams, 'scoreboard')} />}
      {screen==='spin-wheel'   && <SpinWheelScreen onBack={back} />}
      {screen==='icebreaker'   && <IcebreakerScreen onBack={back} />}
      {screen==='seating'      && <SeatingScreen onBack={back} />}
      {screen==='lucky-draw'   && <LuckyDrawScreen onBack={back} />}
      {screen==='qr-generator' && <QRGeneratorScreen onBack={back} />}
      {screen==='pdf-tools'    && <PDFToolsScreen onBack={back} onNavigate={navigate} onToolBack={backTo(pagePaths['pdf-tools'])} toolId={url.pathname.split('/')[2]} />}
      {!screen && <main className="mx-auto max-w-md px-4 py-10">
        <ToolHeading>Page not found</ToolHeading>
        <PageLink href={pagePaths.welcome} onNavigate={navigate} className="tool-back">← Home</PageLink>
      </main>}
    </div>
  )
}
