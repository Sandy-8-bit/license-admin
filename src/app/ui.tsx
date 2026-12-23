'use client'

import { useCallback, useEffect, useState, type FormEvent } from 'react'
import type { LicenseView } from '@/lib/model'

type Form = { clientId: string; type: 'development' | 'poc'; status: 'active' | 'revoked' | 'inactive' | 'suspended'; startsAt: string; expiresAt: string; key: string }
const utcInput = (date: string | null) => date ? date.slice(0, 16) : ''
const utcIso = (value: string) => new Date(value + 'Z').toISOString()
const prettyDate = (date: string | null) => date ? new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' }).format(new Date(date)) + ' UTC' : 'No expiry'
const initialForm = (): Form => ({ clientId: '', type: 'poc', status: 'active', startsAt: utcInput(new Date().toISOString()), expiresAt: '', key: '' })
const newKey = () => Array.from(crypto.getRandomValues(new Uint8Array(32)), (value) => value.toString(16).padStart(2, '0')).join('')

function Dropdown({ label, value, options, onChange }: { label: string; value: string; options: { value: string; label: string }[]; onChange: (value: string) => void }) {
  const [open, setOpen] = useState(false)
  const id = label.toLowerCase().replace(/\s+/g, '-')
  return <div className="dropdown-field"><span id={`${id}-label`}>{label}</span><div className="dropdown" onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false) }} onKeyDown={(event) => { if (event.key === 'Escape') { setOpen(false); (event.currentTarget.querySelector('.dropdown-trigger') as HTMLButtonElement | null)?.focus() } }}>
    <button type="button" className="dropdown-trigger" aria-labelledby={`${id}-label ${id}-value`} aria-expanded={open} aria-controls={`${id}-options`} onClick={() => setOpen(!open)}><span id={`${id}-value`}>{options.find((option) => option.value === value)?.label}</span><span aria-hidden="true">⌄</span></button>
    {open && <div className="dropdown-menu" id={`${id}-options`}>{options.map((option) => <button type="button" key={option.value} className={option.value === value ? 'chosen' : ''} onClick={() => { onChange(option.value); setOpen(false) }}>{option.label}{option.value === value && <span aria-hidden="true">✓</span>}</button>)}</div>}
  </div></div>
}

export function Dashboard() {
  const [records, setRecords] = useState<LicenseView[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState<LicenseView | null>(null)
  const [creating, setCreating] = useState(false)
  const [form, setForm] = useState<Form>(initialForm)
  const [saving, setSaving] = useState(false)
  const [truncated, setTruncated] = useState(false)
  const [setupRequired, setSetupRequired] = useState(false)
  const [localSetup, setLocalSetup] = useState(false)
  const [configuring, setConfiguring] = useState(false)
  const [adminUser, setAdminUser] = useState('')
  const [adminPassword, setAdminPassword] = useState('')
  const [setupSaving, setSetupSaving] = useState(false)
  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch('/api/licenses', { cache: 'no-store' })
      const body = await res.json()
      if (!res.ok) { setSetupRequired(body.setupRequired === true); throw new Error(body.error || 'Could not load licenses.') }
      setSetupRequired(false)
      setRecords(body.licenses); setTruncated(body.truncated); setError('')
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not reach the server.') }
    finally { setLoading(false) }
  }, [])
  useEffect(() => { setLocalSetup(['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname)); void load() }, [load])
  async function setup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setSetupSaving(true); setError('')
    try {
      const res = await fetch('/api/setup', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ user: adminUser, password: adminPassword }) })
      const body = await res.json()
      if (!res.ok) throw new Error(body.error || 'Could not configure administrator.')
      setAdminPassword(''); setConfiguring(false); setSetupRequired(false)
      await load()
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not configure administrator.') }
    finally { setSetupSaving(false) }
  }
  const edit = (item: LicenseView) => {
    setSelected(item); setCreating(false); setError(''); setNotice('')
    setForm({ clientId: item.clientId, type: item.type === 'development' ? 'development' : 'poc', status: ['active', 'revoked', 'inactive', 'suspended'].includes(item.status) ? item.status as Form['status'] : 'revoked', startsAt: utcInput(item.startsAt), expiresAt: utcInput(item.expiresAt), key: '' })
  }
  const create = () => { setSelected(null); setCreating(true); setForm(initialForm()); setError(''); setNotice('') }
  const close = () => { setSelected(null); setCreating(false); setForm(initialForm()) }
  const change = (name: keyof Form, value: string) => setForm((current) => ({ ...current, [name]: value }))
  async function remove(item: LicenseView) {
    if (!window.confirm(`Delete the license for ${item.clientId}? This cannot be undone. Access may continue until the backend cache refreshes.`)) return
    setSaving(true); setError(''); setNotice('')
    try {
      const res = await fetch('/api/licenses', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: item.id }) })
      const body = await res.json()
      if (!res.ok) throw new Error(body.error || 'Could not delete license.')
      if (selected?.id === item.id) close()
      setNotice('License deleted. Backend access may continue until its cache refreshes.')
      await load()
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not delete license.') }
    finally { setSaving(false) }
  }
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setSaving(true); setError(''); setNotice('')
    try {
      const res = await fetch('/api/licenses', { method: creating ? 'POST' : 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...(selected ? { id: selected.id } : {}), ...form, startsAt: selected?.startsAt && form.startsAt === utcInput(selected.startsAt) ? selected.startsAt : form.startsAt ? utcIso(form.startsAt) : '', expiresAt: selected?.expiresAt && form.expiresAt === utcInput(selected.expiresAt) ? selected.expiresAt : form.expiresAt ? utcIso(form.expiresAt) : null, key: form.key || undefined }) })
      const body = await res.json()
      if (!res.ok) throw new Error(body.error || 'Could not save license.')
      const rotated = Boolean(form.key)
      close(); setNotice(rotated ? 'Saved. Store the original key securely and configure it in the client backend.' : 'License saved.')
      await load()
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not save license.') }
    finally { setSaving(false) }
  }
  const visible = records.filter((record) => `${record.clientId} ${record.type} ${record.status} ${record.effective}`.toLowerCase().includes(query.toLowerCase()))
  const counts = { active: records.filter((r) => r.effective === 'Active').length, attention: records.filter((r) => r.effective !== 'Active').length }
  return <main className="shell">
    <header className="topbar"><a className="brand" href="/"><img src="/wise-maestro-logo.png" alt="Wise Maestro" /><span className="brand-label">LICENSE MANAGER</span></a><span className="private"><span /> ADMIN CONSOLE</span></header>
    <section className="hero"><div><p className="eyebrow">WORKSPACE / LICENSES</p><h1>License management<span>.</span></h1><p className="intro">Manage client access, renewals, and development licenses from one place.</p></div><button className="primary" onClick={create}><span>＋</span> Create license</button></section>
    <div className="metrics"><div><span>ALL LICENSES</span><strong>{loading ? '—' : records.length}</strong><small>Records loaded</small></div><div><span>ACTIVE</span><strong>{loading ? '—' : counts.active}</strong><small><i className="dot green" />Currently valid</small></div><div><span>NEEDS ATTENTION</span><strong>{loading ? '—' : counts.attention}</strong><small><i className="dot orange" />Review access or dates</small></div></div>
    {error && <div className="alert error" role="alert">{error} {setupRequired && (localSetup ? !configuring && <button type="button" className="secondary" onClick={() => setConfiguring(true)}>Configure</button> : <span> For Vercel, set LICENSE_ADMIN_USER and LICENSE_ADMIN_PASSWORD in your project environment variables, then redeploy.</span>)}</div>}{notice && <div className="alert" role="status">{notice}</div>}
    {configuring && <section className="panel setup-panel"><h2>Configure administrator</h2><p>Choose the credentials used to manage licenses on this computer.</p><form onSubmit={(event) => void setup(event)}><label>Username<input required maxLength={100} autoComplete="username" value={adminUser} onChange={(event) => setAdminUser(event.target.value)} /></label><label>Password<input required type="password" minLength={16} maxLength={512} autoComplete="new-password" value={adminPassword} onChange={(event) => setAdminPassword(event.target.value)} /><small>At least 16 characters.</small></label><div className="drawer-actions"><button type="button" className="secondary" onClick={() => { setConfiguring(false); setAdminPassword('') }}>Cancel</button><button className="primary" disabled={setupSaving}>{setupSaving ? 'Saving…' : 'Save configuration'}</button></div></form></section>}
    <section className="panel"><div className="panel-head"><div><h2>Licenses <span>{records.length}</span></h2><p>All client and development licenses</p></div><div className="controls"><input aria-label="Search licenses" placeholder="Search licenses..." value={query} onChange={(e) => setQuery(e.target.value)} /><button className="secondary" onClick={() => void load()} disabled={loading}>↻ Refresh</button></div></div>
      {truncated && <p className="table-note">Showing the first 1,000 records. Refine the list in Atlas if needed.</p>}
      <div className="table-wrap"><table><thead><tr><th>CLIENT</th><th>TYPE</th><th>STATUS</th><th>STARTS</th><th>EXPIRES</th><th /></tr></thead><tbody>{visible.map((item) => <tr key={item.id}><td><div className="client"><span className="avatar">{item.clientId.slice(0, 1).toUpperCase() || '?'}</span><div><strong>{item.clientId}</strong><small>Client ID</small></div></div></td><td><span className="type">{item.type}</span></td><td><span className={'badge ' + item.effective.toLowerCase()}><i />{item.effective}</span><small className="stored">Stored: {item.status || 'missing'}</small></td><td>{item.startsAt ? prettyDate(item.startsAt) : 'Invalid date'}</td><td>{prettyDate(item.expiresAt)}</td><td><button className="edit" onClick={() => edit(item)} aria-label={`Edit ${item.clientId}`} title="Edit license"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M12 20h9M16.5 3.5a2.12 2.12 0 0 1 3 3L8 18l-4 1 1-4Z" /></svg></button><button className="delete" onClick={() => void remove(item)} disabled={saving} aria-label={`Delete ${item.clientId}`} title="Delete license"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M4 7h16M10 11v6m4-6v6M5 7l1 13h12l1-13M9 7V4h6v3" /></svg></button></td></tr>)}</tbody></table>{!loading && visible.length === 0 && <div className="empty"><strong>No licenses found</strong><p>{query ? 'Try a different search.' : 'Create a license to get started.'}</p></div>}{loading && <div className="empty">Loading licenses…</div>}</div>
    </section><p className="footer">WISEMAESTRO <span>•</span> LICENSE ADMINISTRATION <span>•</span> ALL TIMES UTC</p>
    {(creating || selected) && <div className="overlay" onMouseDown={(event) => { if (event.target === event.currentTarget) close() }}><section className="drawer" role="dialog" aria-modal="true" aria-labelledby="drawer-title"><div className="drawer-head"><div><p className="eyebrow">{creating ? 'NEW RECORD' : 'MANAGE ACCESS'}</p><h2 id="drawer-title">{creating ? 'Create license' : 'Edit license'}</h2></div><button className="close" onClick={close} aria-label="Close">×</button></div><p className="drawer-intro">{creating ? 'Add a license for a client or your development environment.' : 'Changes may take up to one hour to reach each backend instance.'}</p><form onSubmit={(e) => void save(e)}>
      <label>Client ID<input required disabled={!creating} value={form.clientId} pattern="[a-zA-Z0-9._-]+" maxLength={100} placeholder="e.g. client-acme" onChange={(e) => change('clientId', e.target.value.replace(/\s/g, '_'))} /><small>Spaces become underscores. Letters, numbers, dots, hyphens and underscores are allowed.</small></label>
      <div className="form-grid"><Dropdown label="License type" value={form.type} onChange={(value) => change('type', value)} options={[{ value: 'poc', label: 'PoC' }, { value: 'development', label: 'Development' }]} /><Dropdown label="Status" value={form.status} onChange={(value) => change('status', value)} options={[{ value: 'active', label: 'Active' }, { value: 'revoked', label: 'Revoked' }, { value: 'inactive', label: 'Inactive' }, { value: 'suspended', label: 'Suspended' }]} /></div>
      <div className="form-grid"><label>Starts at <em>UTC</em><input required type="datetime-local" value={form.startsAt} onChange={(e) => change('startsAt', e.target.value)} /></label><label>Expires at <em>UTC</em><input type="datetime-local" required={form.type === 'poc'} value={form.expiresAt} onChange={(e) => change('expiresAt', e.target.value)} /></label></div><p className="hint">Only development licenses can have no expiry.</p>
      <label>{creating ? 'Original license key' : 'Rotate license key'}<div className="key-row"><input type="text" autoComplete="off" minLength={16} maxLength={512} required={creating} value={form.key} placeholder={creating ? 'Enter or generate a key' : 'Leave blank to keep current key'} onChange={(e) => change('key', e.target.value)} /><button className="secondary" type="button" onClick={() => change('key', newKey())}>Generate</button></div><small>Copy this key before saving. Atlas stores only its hash. The backend needs the original key.</small></label>
      {form.key && <div className="key-warning">Save this key securely before you continue. It cannot be recovered from Atlas.</div>}
      {error && <div className="alert error" role="alert">{error}</div>}<div className="drawer-actions"><button type="button" className="secondary" onClick={close}>Cancel</button><button className="primary" disabled={saving}>{saving ? 'Saving…' : creating ? 'Create license' : 'Save changes'}</button></div></form></section></div>}
  </main>
}
