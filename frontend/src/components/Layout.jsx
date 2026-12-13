import { useState } from 'react'
import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { api } from '../api'

// Sidebar on desktop, top bar on mobile. The current page renders in <Outlet />.
export default function Layout({ user, onLogout }) {
  const navigate = useNavigate()
  const [error, setError] = useState('')

  async function handleLogout() {
    try {
      await api('/auth/logout', { method: 'POST' })
      onLogout()
      navigate('/login')
    } catch (err) {
      setError(err.message)
    }
  }

  return (
    <div className="layout">
      <aside className="sidebar">
        <div className="brand">WorkFlow</div>
        <nav>
          <NavLink to="/" end>Today</NavLink>
          <NavLink to="/projects">Projects</NavLink>
          <NavLink to="/tasks">Tasks</NavLink>
        </nav>
        <div className="account">
          <span className="muted">{user.username}</span>
          <button type="button" className="link-button" onClick={handleLogout}>
            Log out
          </button>
          {error && <span className="error">{error}</span>}
        </div>
      </aside>
      <main className="content">
        <Outlet />
      </main>
    </div>
  )
}
