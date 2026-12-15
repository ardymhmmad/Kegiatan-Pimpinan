// Vercel Serverless Function — hanya untuk Superadmin. Butuh env SUPABASE_SERVICE_ROLE_KEY.
import { createClient } from '@supabase/supabase-js'

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' })
  try {
    const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY
    if (!url || !key) return res.status(500).json({ error: 'SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY belum diset di Vercel' })
    const sb = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })

    const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '')
    if (!token) return res.status(401).json({ error: 'Token tidak ada' })
    const { data: u, error: ue } = await sb.auth.getUser(token)
    if (ue || !u?.user) return res.status(401).json({ error: 'Sesi tidak valid' })
    const { data: me } = await sb.from('profiles').select('role').eq('id', u.user.id).maybeSingle()
    if (me?.role !== 'superadmin') return res.status(403).json({ error: 'Hanya Superadmin yang boleh' })

    const { action, ...p } = req.body || {}
    const fail = (code, msg) => res.status(code).json({ error: msg })

    if (action === 'list') {
      const { data: profiles, error } = await sb.from('profiles').select('*').order('full_name')
      if (error) throw error
      const { data: au, error: e2 } = await sb.auth.admin.listUsers({ perPage: 1000 })
      if (e2) throw e2
      const emails = Object.fromEntries(au.users.map(x => [x.id, x.email]))
      return res.json({ users: profiles.map(x => ({ ...x, email: emails[x.id] || '' })) })
    }
    if (action === 'create') {
      if (!p.email || !p.password) return fail(400, 'Email dan password wajib')
      if (p.password.length < 6) return fail(400, 'Password minimal 6 karakter')
      const { data, error } = await sb.auth.admin.createUser({
        email: p.email, password: p.password, email_confirm: true,
        user_metadata: { full_name: p.full_name || p.email },
        app_metadata: { role: p.role === 'superadmin' ? 'superadmin' : 'staff_bidang', division_id: p.division_id || null },
      })
      if (error) throw error
      return res.json({ id: data.user.id })
    }
    if (action === 'update') {
      const patch = { full_name: p.full_name, role: p.role, division_id: p.division_id || null }
      const { error } = await sb.from('profiles').update(patch).eq('id', p.id)
      if (error) throw error
      return res.json({ ok: true })
    }
    if (action === 'reset') {
      if (!p.password || p.password.length < 6) return fail(400, 'Password minimal 6 karakter')
      const { error } = await sb.auth.admin.updateUserById(p.id, { password: p.password })
      if (error) throw error
      return res.json({ ok: true })
    }
    if (action === 'delete') {
      if (p.id === u.user.id) return fail(400, 'Tidak bisa menghapus akun sendiri')
      const { error } = await sb.auth.admin.deleteUser(p.id)
      if (error) throw error
      return res.json({ ok: true })
    }
    return fail(400, 'Aksi tidak dikenal')
  } catch (e) {
    console.error(e)
    return res.status(500).json({ error: e.message || 'Server error' })
  }
}
