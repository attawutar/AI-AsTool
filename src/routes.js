export const pagePaths = {
  welcome: '/',
  host: '/groups',
  participant: '/groups/join',
  timer: '/timer',
  poll: '/poll',
  'poll-create': '/poll/create',
  'poll-join': '/poll/join',
  qna: '/live-qa',
  'qna-join': '/live-qa/join',
  scoreboard: '/scoreboard',
  'scoreboard-create': '/scoreboard/create',
  'scoreboard-watch': '/scoreboard/watch',
  'spin-wheel': '/spin-wheel',
  icebreaker: '/icebreaker',
  seating: '/seating-planner',
  'lucky-draw': '/lucky-draw',
  'qr-generator': '/qr-generator',
  'pdf-tools': '/pdf-tools',
}

export const participantPages = {
  qna: 'qna-join',
  group: 'participant',
  poll: 'poll-join',
  scoreboard: 'scoreboard-watch',
}

export function pageAt(pathname, params) {
  const path = pathname.replace(/\/+$/, '') || '/'
  if (path === '/') {
    for (const [activity, page] of Object.entries(participantPages)) {
      if (params.has(activity)) return activity === 'qna' ? 'qna' : page
    }
  }
  if (/^\/pdf-tools\/[^/]+$/.test(path)) return 'pdf-tools'
  return Object.keys(pagePaths).find(page => pagePaths[page] === path)
}

export function replaceSearchParam(name, value) {
  const url = new URL(window.location.href)
  if (value) url.searchParams.set(name, value)
  else url.searchParams.delete(name)
  if (url.href !== window.location.href) window.history.replaceState(window.history.state, '', url)
}
