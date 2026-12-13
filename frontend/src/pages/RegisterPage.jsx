import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { api } from '../api'
import { ErrorMessage } from '../components/Message'

export default function RegisterPage({ onLogin }) {
  const navigate = useNavigate()
  const [form, setForm] = useState({ username: '', email: '', password: '', confirm: '' })
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  function updateField(event) {
    setForm({ ...form, [event.target.name]: event.target.value })
  }

  async function handleSubmit(event) {
    event.preventDefault()
    // Quick checks in the browser; the server checks everything again.
    if (!form.username.trim() || !form.email.trim() || !form.password) {
      setError('Please fill in every field.')
      return
    }
    if (form.password.length < 8 || form.password.length > 128) {
      setError('Password must be 8-128 characters.')
      return
    }
    if (form.password !== form.confirm) {
      setError('Passwords do not match.')
      return
    }
    setError('')
    setSaving(true)
    try {
      const user = await api('/auth/register', {
        method: 'POST',
        body: { username: form.username, email: form.email, password: form.password },
      })
      onLogin(user)
      navigate('/')
    } catch (err) {
      setError(err.message)
      setSaving(false)
    }
  }

  return (
    <div className="auth-page">
      <h1 className="brand">WorkFlow</h1>
      <h2>Create an account</h2>
      <form onSubmit={handleSubmit} className="form" noValidate>
        <ErrorMessage message={error} />
        <label>
          Username
          <input name="username" value={form.username} onChange={updateField} autoComplete="username" autoFocus />
          <span className="hint">3–30 letters, numbers, or underscores</span>
        </label>
        <label>
          Email
          <input name="email" type="email" value={form.email} onChange={updateField} autoComplete="email" />
        </label>
        <label>
          Password
          <input name="password" type="password" value={form.password} onChange={updateField} autoComplete="new-password" />
          <span className="hint">8–128 characters</span>
        </label>
        <label>
          Confirm password
          <input name="confirm" type="password" value={form.confirm} onChange={updateField} autoComplete="new-password" />
        </label>
        <button type="submit" className="button" disabled={saving}>
          {saving ? 'Creating account…' : 'Create account'}
        </button>
      </form>
      <p>
        Already have an account? <Link to="/login">Log in</Link>
      </p>
    </div>
  )
}
