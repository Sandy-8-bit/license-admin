import { createHash } from 'node:crypto'
import { NextRequest, NextResponse } from 'next/server'
import { MongoServerError, ObjectId } from 'mongodb'
import { authorize } from '@/lib/auth'
import { licenses } from '@/lib/db'
import { effectiveStatus, licenseEditInput, licenseInput } from '@/lib/model'

export const dynamic = 'force-dynamic'
const response = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } })
const safeError = (error: unknown) => error instanceof MongoServerError && error.code === 11000
  ? response({ error: 'A license with that client ID already exists.' }, 409)
  : response({ error: 'Database operation failed. Check server configuration, Atlas access and the unique client_id index.' }, 503)
const parseDate = (value: unknown) => value instanceof Date && !Number.isNaN(value.valueOf()) ? value : null

export async function GET(req: NextRequest) {
  const denied = authorize(req)
  if (denied) return denied
  try {
    const collection = await licenses()
    const records = await collection.find({}, { projection: { client_id: 1, type: 1, status: 1, starts_at: 1, expires_at: 1 } }).sort({ client_id: 1 }).limit(1001).toArray()
    const data = records.slice(0, 1000).map((doc) => {
      const startsAt = parseDate(doc.starts_at)
      const expiresAt = parseDate(doc.expires_at)
      const status = typeof doc.status === 'string' ? doc.status : ''
      const type = typeof doc.type === 'string' ? doc.type : ''
      return { id: String(doc._id), clientId: String(doc.client_id ?? ''), type, status, startsAt: startsAt?.toISOString() ?? null, expiresAt: expiresAt?.toISOString() ?? null,
        effective: doc.expires_at === null || expiresAt ? effectiveStatus({ status, type, startsAt, expiresAt }) : 'Invalid' }
    })
    return response({ licenses: data, truncated: records.length > 1000 })
  } catch (error) { return safeError(error) }
}

export async function POST(req: NextRequest) {
  const denied = authorize(req)
  if (denied) return denied
  try {
    const parsed = licenseInput.safeParse(await req.json())
    if (!parsed.success) return response({ error: parsed.error.issues[0]?.message ?? 'Invalid input.' }, 400)
    const value = parsed.data
    if (!value.key) return response({ error: 'A license key is required.' }, 400)
    const collection = await licenses()
    await collection.createIndex({ client_id: 1 }, { unique: true })
    await collection.insertOne({ client_id: value.clientId, key_hash: createHash('sha256').update(value.key, 'utf8').digest('hex'), type: value.type, status: value.status, starts_at: new Date(value.startsAt), expires_at: value.expiresAt ? new Date(value.expiresAt) : null })
    return response({ ok: true }, 201)
  } catch (error) { return safeError(error) }
}

export async function PATCH(req: NextRequest) {
  const denied = authorize(req)
  if (denied) return denied
  try {
    const json: unknown = await req.json()
    if (!json || typeof json !== 'object' || !('id' in json) || typeof json.id !== 'string' || !ObjectId.isValid(json.id)) return response({ error: 'Invalid record ID.' }, 400)
    const parsed = licenseEditInput.safeParse(json)
    if (!parsed.success) return response({ error: parsed.error.issues[0]?.message ?? 'Invalid input.' }, 400)
    const value = parsed.data
    const update: Record<string, unknown> = { type: value.type, status: value.status, starts_at: new Date(value.startsAt), expires_at: value.expiresAt ? new Date(value.expiresAt) : null }
    if (value.key) update.key_hash = createHash('sha256').update(value.key, 'utf8').digest('hex')
    const collection = await licenses()
    const result = await collection.updateOne({ _id: new ObjectId(json.id), client_id: value.clientId }, { $set: update })
    return result.matchedCount ? response({ ok: true }) : response({ error: 'License no longer exists or the client ID changed. Refresh the list.' }, 404)
  } catch (error) { return safeError(error) }
}

export async function DELETE(req: NextRequest) {
  const denied = authorize(req)
  if (denied) return denied
  let json: unknown
  try { json = await req.json() } catch { return response({ error: 'Invalid request.' }, 400) }
  if (!json || typeof json !== 'object' || !('id' in json) || typeof json.id !== 'string' || !ObjectId.isValid(json.id)) return response({ error: 'Invalid record ID.' }, 400)
  try {
    const collection = await licenses()
    const result = await collection.deleteOne({ _id: new ObjectId(json.id) })
    return result.deletedCount ? response({ ok: true }) : response({ error: 'License no longer exists. Refresh the list.' }, 404)
  } catch (error) { return safeError(error) }
}
