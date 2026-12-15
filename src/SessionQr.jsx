import { pagePaths, participantPages } from './routes'

export function sessionLink(activity, code) {
  const link = new URL(pagePaths[participantPages[activity]], window.location.origin)
  link.searchParams.set(activity, code)
  return link.href
}

export default function SessionQr({ link, alt, size = 144 }) {
  const params = new URLSearchParams({ size: `${size * 2}x${size * 2}`, data: link })
  return (
    <img src={`https://api.qrserver.com/v1/create-qr-code/?${params}`} alt={alt}
      width={size} height={size} className="shrink-0 rounded-lg bg-white p-2" />
  )
}
