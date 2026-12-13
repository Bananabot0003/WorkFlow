import { useEffect, useState } from 'react'

/**
 * Send a request to the Flask API and return the JSON response.
 * Throws an Error with a readable message if the request fails.
 *
 *   await api('/projects')                                  // GET
 *   await api('/projects', { method: 'POST', body: {...} }) // POST JSON
 */
export async function api(path, options = {}) {
  const settings = {
    method: options.method || 'GET',
    headers: {},
    credentials: 'same-origin', // send the session cookie
  }
  if (options.body !== undefined) {
    settings.headers['Content-Type'] = 'application/json'
    settings.body = JSON.stringify(options.body)
  }

  let response
  try {
    response = await fetch('/api' + path, settings)
  } catch {
    throw new Error('Could not reach the server. Check your connection and try again.')
  }

  let data = null
  try {
    data = await response.json()
  } catch {
    data = null // body was empty or not JSON
  }

  if (!response.ok) {
    // Session expired or logged out in another tab: go back to the login page.
    if (response.status === 401 && !path.startsWith('/auth/')) {
      window.location.href = '/login'
    }
    if (data && data.error) {
      throw new Error(data.error)
    }
    if (response.status >= 500) {
      throw new Error('The server is not responding. Is the backend running?')
    }
    throw new Error(`Request failed (${response.status}).`)
  }
  return data
}

/**
 * React hook that loads data from the API when the component appears
 * (and again whenever `path` changes or reload() is called).
 */
export function useApi(path) {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [reloadCount, setReloadCount] = useState(0)

  useEffect(() => {
    let ignore = false // ignore results that arrive after the page changed
    // (The linter warns about setting state here. It's the standard
    // "fetch data in an effect" pattern, so we accept the extra render.)
    setLoading(true)
    setError('')
    api(path)
      .then((result) => {
        if (!ignore) setData(result)
      })
      .catch((err) => {
        if (!ignore) setError(err.message)
      })
      .finally(() => {
        if (!ignore) setLoading(false)
      })
    return () => {
      ignore = true
    }
  }, [path, reloadCount])

  return { data, loading, error, reload: () => setReloadCount((n) => n + 1) }
}
