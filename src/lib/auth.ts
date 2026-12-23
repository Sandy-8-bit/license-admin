import 'server-only'
import { createHash, timingSafeEqual } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { NextRequest, NextResponse } from 'next/server'

function same(a: string, b: string): boolean {
  return timingSafeEqual(createHash('sha256').update(a).digest(), createHash('sha256').update(b).digest())
}
export const credentialsPath = join(process.cwd(), '.license-admin-credentials.json')
export function credentials(): { user: string; password: string } | null {
  const user = process.env.LICENSE_ADMIN_USER
  const password = process.env.LICENSE_ADMIN_PASSWORD
  if (user && password && password.length >= 16) return { user, password }
  try {
    const stored = JSON.parse(readFileSync(credentialsPath, 'utf8'))
    if (typeof stored.user === 'string' && stored.user && typeof stored.password === 'string' && stored.password.length >= 16) return stored
  } catch { /* Credentials have not been configured. */ }
  return null
}
export function authorize(req: NextRequest): NextResponse | null {
  const configured = credentials()
  if (!configured) return NextResponse.json({ error: 'Configure LICENSE_ADMIN_USER and a password of at least 16 characters.', setupRequired: true }, { status: 503 })
  const header = req.headers.get('authorization') ?? ''
  const match = /^Basic ([A-Za-z0-9+/]+={0,2})$/i.exec(header)
  const decoded = match ? Buffer.from(match[1], 'base64').toString('utf8') : ''
  const colon = decoded.indexOf(':')
  const valid = colon >= 0 && same(decoded.slice(0, colon), configured.user) && same(decoded.slice(colon + 1), configured.password)
  if (!valid) return NextResponse.json({ error: 'Sign in to manage licenses.' }, { status: 401, headers: { 'WWW-Authenticate': 'Basic realm="WiseMaestro license admin", charset="UTF-8"', 'Cache-Control': 'no-store' } })
  if (!['GET', 'HEAD'].includes(req.method)) {
    const origin = req.headers.get('origin')
    const host = req.headers.get('host')
    let allowed = false
    try {
      const parsed = origin ? new URL(origin) : null
      allowed = Boolean(parsed && parsed.host === host && parsed.protocol === req.nextUrl.protocol)
    } catch { /* Invalid origins are rejected. */ }
    if (!allowed) return NextResponse.json({ error: 'Request origin is not allowed.' }, { status: 403 })
  }
  return null
}
