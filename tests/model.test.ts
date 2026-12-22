import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { effectiveStatus, licenseEditInput, licenseInput } from '../src/lib/model.ts'

const sample = { clientId: 'client-a', type: 'poc', status: 'active', startsAt: '2027-01-01T00:00:00Z', expiresAt: '2027-02-01T00:00:00Z', key: 'a'.repeat(32) }
test('validates PoC and development expiry rules', () => {
  assert.equal(licenseInput.safeParse(sample).success, true)
  assert.equal(licenseInput.safeParse({ ...sample, expiresAt: null }).success, false)
  assert.equal(licenseInput.safeParse({ ...sample, type: 'development', expiresAt: null }).success, true)
  assert.equal(licenseInput.safeParse({ ...sample, expiresAt: sample.startsAt }).success, false)
  assert.equal(licenseInput.safeParse({ ...sample, clientId: '$bad' }).success, false)
})
test('allows existing client IDs to be edited without changing them', () => {
  const legacy = { ...sample, clientId: 'legacy client@site' }
  assert.equal(licenseInput.safeParse(legacy).success, false)
  assert.equal(licenseEditInput.parse(legacy).clientId, legacy.clientId)
})
test('computes status with inclusive start and exclusive expiry', () => {
  const record = { status: 'active', type: 'poc', startsAt: new Date(sample.startsAt), expiresAt: new Date(sample.expiresAt) }
  assert.equal(effectiveStatus(record, new Date('2026-12-31T23:59:59Z')), 'Scheduled')
  assert.equal(effectiveStatus(record, new Date(sample.startsAt)), 'Active')
  assert.equal(effectiveStatus(record, new Date(sample.expiresAt)), 'Expired')
  assert.equal(effectiveStatus({ ...record, status: 'revoked' }, new Date(sample.startsAt)), 'Blocked')
  assert.equal(effectiveStatus({ ...record, type: 'poc', expiresAt: null }), 'Invalid')
})
