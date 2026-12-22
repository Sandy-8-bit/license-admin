import { z } from 'zod'

const date = z.iso.datetime({ offset: true })
const makeLicenseInput = (clientId: z.ZodString) => z.object({
  clientId,
  type: z.enum(['development', 'poc']),
  status: z.enum(['active', 'revoked', 'inactive', 'suspended']),
  startsAt: date,
  expiresAt: date.nullable(),
  key: z.string().min(16).max(512).optional(),
}).superRefine((value, ctx) => {
  if (value.type === 'poc' && !value.expiresAt) {
    ctx.addIssue({ code: 'custom', path: ['expiresAt'], message: 'PoC licenses require an expiry date.' })
  }
  if (value.expiresAt && Date.parse(value.expiresAt) <= Date.parse(value.startsAt)) {
    ctx.addIssue({ code: 'custom', path: ['expiresAt'], message: 'Expiry must be after the start date.' })
  }
})
export const licenseInput = makeLicenseInput(z.string().trim().min(1).max(100).regex(/^[a-zA-Z0-9._-]+$/, 'Client ID may contain only letters, numbers, dots, hyphens and underscores.'))
export const licenseEditInput = makeLicenseInput(z.string().min(1))
export type LicenseInput = z.infer<typeof licenseInput>
export type LicenseView = {
  id: string; clientId: string; type: string; status: string
  startsAt: string | null; expiresAt: string | null; effective: string
}
export function effectiveStatus(record: { status: string; type: string; startsAt: Date | null; expiresAt: Date | null }, now = new Date()): string {
  if (record.status !== 'active') return 'Blocked'
  if (!record.startsAt || !['development', 'poc'].includes(record.type)) return 'Invalid'
  if (!record.expiresAt && record.type !== 'development') return 'Invalid'
  if (record.expiresAt && record.expiresAt <= now) return 'Expired'
  if (record.startsAt > now) return 'Scheduled'
  return 'Active'
}
