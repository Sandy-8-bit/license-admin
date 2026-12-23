import { writeFile } from 'node:fs/promises'
import { NextRequest, NextResponse } from 'next/server'
import { credentials, credentialsPath } from '@/lib/auth'

export const runtime = 'nodejs'

export async function POST(req: NextRequest) {
  const reply = (body: object, status: number) => NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } })
  // Setup is only intended for the local server, and must come from its own page.
  try {
    const origin = new URL(req.headers.get('origin') || '')
    const host = req.headers.get('host')
    if (!['127.0.0.1', 'localhost', '[::1]'].includes(origin.hostname) || origin.host !== host || origin.protocol !== req.nextUrl.protocol) return reply({ error: 'Setup is only available from the local application.' }, 403)
  } catch { return reply({ error: 'Request origin is not allowed.' }, 403) }
  if (credentials()) return reply({ error: 'Administrator credentials are already configured.' }, 409)
  let body: unknown
  try { body = await req.json() } catch { return reply({ error: 'Invalid request.' }, 400) }
  if (!body || typeof body !== 'object' || !('user' in body) || !('password' in body) || typeof body.user !== 'string' || typeof body.password !== 'string' || !body.user.trim() || body.user.includes(':') || /[\r\n]/.test(body.user) || body.user.length > 100 || body.password.length < 16 || body.password.length > 512) return reply({ error: 'Enter a username without a colon and a password of at least 16 characters.' }, 400)
  try {
    await writeFile(credentialsPath, JSON.stringify({ user: body.user.trim(), password: body.password }), { flag: 'wx', mode: 0o600 })
    return reply({ ok: true }, 201)
  } catch {
    return reply({ error: 'Could not save credentials. Check the local credentials file and folder permissions.' }, 500)
  }
}
