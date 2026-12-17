// WorkFlow browser test: clicks through the real app in Google Chrome.
//
// Before running:  backend running (python app.py), frontend running
// (npm run dev), and demo data loaded (python seed.py).
// Run:  npm run test:e2e        (from the frontend folder)
//
// It creates an account named testerNNNNNN each run, so run it against a
// separate test database (see "Tests" in the README).
import { mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'

const BASE = process.env.BASE_URL || 'http://localhost:5173'
const CHROME_PATH =
  process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const SHOTS = join(dirname(fileURLToPath(import.meta.url)), 'screenshots')
mkdirSync(SHOTS, { recursive: true })
const results = []
let failures = 0

async function check(name, fn) {
  try {
    await fn()
    results.push(`PASS  ${name}`)
  } catch (err) {
    failures++
    results.push(`FAIL  ${name}\n      ${String(err.message).split('\n')[0]}`)
  }
}
function assert(cond, msg) {
  if (!cond) throw new Error(msg)
}

let browser
try {
  browser = await chromium.launch({ executablePath: CHROME_PATH, headless: true })
} catch (err) {
  console.error(`Could not start Chrome at: ${CHROME_PATH}\nSet CHROME_PATH to your Chrome/Chromium executable.\n${err.message}`)
  process.exit(2)
}

// Stop early with a clear message if the app isn't running.
try {
  const res = await fetch(BASE + '/api/auth/me')
  if (res.status !== 401 && res.status !== 200) throw new Error(`/api/auth/me returned ${res.status}`)
} catch (err) {
  console.error(`WorkFlow is not reachable at ${BASE}. Start the backend and frontend first.\n${err.message}`)
  await browser.close()
  process.exit(2)
}
const context = await browser.newContext({ viewport: { width: 1280, height: 800 } })
const page = await context.newPage()
const consoleErrors = []
// Ignore Chrome's network log lines for 4xx responses the tests trigger on purpose.
page.on('console', (m) => {
  if (m.type() === 'error' && !m.text().startsWith('Failed to load resource')) consoleErrors.push(m.text())
})
page.on('pageerror', (e) => consoleErrors.push('pageerror: ' + e.message))
page.on('dialog', (d) => d.accept()) // accept "Are you sure you want to delete?" prompts

const user = 'tester' + Date.now().toString().slice(-6)
const today = new Date()
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

await check('Unauthenticated visit redirects to /login', async () => {
  await page.goto(BASE + '/tasks')
  await page.waitForURL('**/login')
})

await check('Login with wrong password shows an error', async () => {
  await page.fill('input[autocomplete=username]', 'demo')
  await page.fill('input[type=password]', 'wrongpassword')
  await page.click('button[type=submit]')
  await page.getByText('Invalid username or password.').waitFor()
})

await check('Register: mismatched passwords rejected in browser', async () => {
  await page.click('text=Create an account')
  await page.fill('input[name=username]', user)
  await page.fill('input[name=email]', `${user}@example.com`)
  await page.fill('input[name=password]', 'password123')
  await page.fill('input[name=confirm]', 'password999')
  await page.click('button[type=submit]')
  await page.getByText('Passwords do not match.').waitFor()
})

await check('Register: server rejects invalid username', async () => {
  await page.fill('input[name=username]', 'bad name!')
  await page.fill('input[name=confirm]', 'password123')
  await page.click('button[type=submit]')
  await page.getByText('Username must be 3-30 characters').waitFor()
})

await check('Register: password over 128 characters rejected', async () => {
  await page.fill('input[name=password]', 'x'.repeat(129))
  await page.fill('input[name=confirm]', 'x'.repeat(129))
  await page.click('button[type=submit]')
  await page.getByText('Password must be 8-128 characters.').waitFor()
  await page.fill('input[name=password]', 'password123')
  await page.fill('input[name=confirm]', 'password123')
})

await check('Register new account lands on Today', async () => {
  await page.fill('input[name=username]', user)
  await page.click('button[type=submit]')
  await page.waitForURL(BASE + '/')
  await page.getByRole('heading', { name: 'Today', exact: true }).waitFor()
  await page.getByText('Nothing due today.').waitFor()
  await page.getByText(user).waitFor()
})

await check('New task with no projects asks for a project first', async () => {
  await page.click('text=+ New task')
  await page.getByText('Every task belongs to a project').waitFor()
})

await check('Project form: empty name shows error', async () => {
  await page.goto(BASE + '/projects/new')
  await page.click('button[type=submit]')
  await page.getByText('Name is required.').waitFor()
})

await check('Create project', async () => {
  await page.fill('input[name=name]', 'E2E Project')
  await page.fill('textarea[name=description]', 'Created by the browser test')
  await page.selectOption('select[name=priority]', 'high')
  await page.click('button[type=submit]')
  await page.getByRole('heading', { name: 'E2E Project' }).waitFor()
  await page.getByText('No tasks in this project yet.').waitFor()
})

await check('Task form: empty title shows error', async () => {
  await page.click('text=+ Add task')
  await page.click('button[type=submit]')
  await page.getByText('Title is required.').waitFor()
})

await check('Create two tasks from project page (project preselected)', async () => {
  await page.fill('input[name=title]', 'Task due today')
  await page.fill('input[name=due_date]', iso(today))
  await page.click('button[type=submit]')
  await page.getByText('Task due today').waitFor()
  await page.click('text=+ Add task')
  await page.fill('input[name=title]', 'Second task')
  await page.selectOption('select[name=status]', 'in_progress')
  await page.click('button[type=submit]')
  await page.getByText('Second task').waitFor()
  await page.getByText('0/2 done · 0%').waitFor()
})

await check('Edit task title and priority', async () => {
  await page.locator('li', { hasText: 'Second task' }).getByRole('link', { name: 'Edit' }).click()
  await page.fill('input[name=title]', 'Second task (edited)')
  await page.selectOption('select[name=priority]', 'low')
  await page.click('button[type=submit]')
  await page.getByText('Second task (edited)').waitFor()
})

await check('Mark task complete via checkbox updates progress', async () => {
  await page.locator('li', { hasText: 'Task due today' }).locator('input[type=checkbox]').click()
  await page.getByText('1/2 done · 50%').waitFor()
  await page.locator('li', { hasText: 'Task due today' }).getByText(/Completed/).waitFor()
})

await check('Change status via dropdown', async () => {
  await page.locator('li', { hasText: 'Second task (edited)' }).locator('select').selectOption('done')
  await page.getByText('2/2 done · 100%').waitFor()
})

await check('Tasks page filter by status', async () => {
  await page.click('nav >> text=Tasks')
  await page.getByText('Second task (edited)').waitFor()
  await page.selectOption('.filters label:has-text("Status") select', 'todo')
  await page.getByText('No tasks match these filters.').waitFor()
  assert(page.url().includes('status=todo'), 'filter not in URL')
  await page.selectOption('.filters label:has-text("Status") select', 'done')
  await page.getByText('Second task (edited)').waitFor()
  await page.click('text=Clear filters')
})

await check('Tasks page filter by project', async () => {
  await page.selectOption('.filters label:has-text("Project") select', { label: 'E2E Project' })
  assert(page.url().includes('project='), 'project filter not in URL')
  assert((await page.locator('.task-row').count()) === 2, 'expected 2 tasks')
})

await check('Delete task', async () => {
  await page.locator('li', { hasText: 'Task due today' }).getByRole('button', { name: 'Delete' }).click()
  await page.locator('li', { hasText: 'Task due today' }).waitFor({ state: 'detached' })
})

await check('Edit project status', async () => {
  await page.click('nav >> text=Projects')
  await page.locator('li', { hasText: 'E2E Project' }).getByRole('link', { name: 'Edit' }).click()
  await page.selectOption('select[name=status]', 'on_hold')
  await page.click('button[type=submit]')
  await page.waitForURL('**/projects?page=1')
  await page.locator('li', { hasText: 'E2E Project' }).getByText('On hold').waitFor()
})

await check('Delete project removes it and its tasks', async () => {
  await page.locator('li', { hasText: 'E2E Project' }).getByRole('button', { name: 'Delete' }).click()
  await page.getByText("You don't have any projects yet").waitFor()
  await page.click('nav >> text=Tasks')
  await page.getByText('No tasks yet.').waitFor()
})

// Create records quickly through the API (using the logged-in session).
async function apiRequest(method, path, body) {
  return page.evaluate(async ([method, path, body]) => {
    const res = await fetch('/api' + path, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
    })
    return { status: res.status, data: await res.json() }
  }, [method, path, body])
}
const rowCount = (selector) => page.locator(selector).count()

await check('Pagination: Tasks page shows 10 per page with Previous/Next', async () => {
  // 2 projects with tasks + 10 empty projects = 12 projects; 22 tasks.
  const a = (await apiRequest('POST', '/projects', { name: 'Paging A' })).data.id
  const b = (await apiRequest('POST', '/projects', { name: 'Paging B' })).data.id
  for (let n = 1; n <= 18; n++) {
    const day = String(n).padStart(2, '0')
    await apiRequest('POST', '/tasks', {
      project_id: a, title: `A task ${day}`, due_date: `2031-01-${day}`, status: n <= 15 ? 'todo' : 'done',
    })
  }
  for (let n = 1; n <= 4; n++) await apiRequest('POST', '/tasks', { project_id: b, title: `B task ${n}` })
  for (let n = 1; n <= 10; n++) await apiRequest('POST', '/projects', { name: `Zeta ${String(n).padStart(2, '0')}` })

  await page.goto(BASE + '/tasks')
  await page.getByText('Page 1 of 3 · 22 tasks').waitFor()
  assert((await rowCount('.task-row')) === 10, 'expected 10 tasks on page 1')
  assert(await page.getByRole('button', { name: '← Previous' }).isDisabled(), 'Previous should be disabled on page 1')
  await page.getByRole('button', { name: 'Next →' }).click()
  await page.getByText('Page 2 of 3 · 22 tasks').waitFor()
  assert(page.url().includes('page=2'), 'page number not in URL')
  await page.getByRole('button', { name: 'Next →' }).click()
  await page.getByText('Page 3 of 3 · 22 tasks').waitFor()
  assert((await rowCount('.task-row')) === 2, 'expected 2 tasks on the last page')
  assert(await page.getByRole('button', { name: 'Next →' }).isDisabled(), 'Next should be disabled on the last page')
  await page.getByRole('button', { name: '← Previous' }).click()
  await page.getByText('Page 2 of 3 · 22 tasks').waitFor()
})

await check('Pagination: filters kept between pages, page 1 when filters change', async () => {
  await page.selectOption('.filters label:has-text("Status") select', 'todo')
  await page.getByText('Page 1 of 2 · 19 tasks').waitFor()
  assert(!page.url().includes('page='), 'changing a filter should go back to page 1')
  await page.getByRole('button', { name: 'Next →' }).click()
  await page.getByText('Page 2 of 2 · 19 tasks').waitFor()
  assert(page.url().includes('status=todo') && page.url().includes('page=2'), 'filter lost when changing page')
  await page.selectOption('.filters label:has-text("Project") select', { label: 'Paging A' })
  await page.getByText('Page 1 of 2 · 15 tasks').waitFor()
  await page.getByRole('button', { name: 'Next →' }).click()
  await page.getByText('Page 2 of 2 · 15 tasks').waitFor()
  assert((await rowCount('.task-row')) === 5, 'expected 5 tasks on page 2')
  const titles = await page.locator('.task-title').allTextContents()
  assert(titles.every((t) => t.startsWith('A task')), 'a task from another project was shown')
})

await check('Pagination: project menus list every project', async () => {
  await page.goto(BASE + '/tasks/new')
  await page.locator('select[name=project_id] option', { hasText: 'Zeta 10' }).waitFor({ state: 'attached' })
  const formOptions = await rowCount('select[name=project_id] option')
  assert(formOptions === 12, `task form should offer all 12 projects, got ${formOptions}`)
  await page.goto(BASE + '/tasks')
  await page.locator('.filters option', { hasText: 'Zeta 10' }).waitFor({ state: 'attached' })
  const filterOptions = await rowCount('.filters label:has-text("Project") option')
  assert(filterOptions === 13, `filter should offer all 12 projects + "All", got ${filterOptions}`)
})

await check('Pagination: Projects page, and deleting the last item on a page', async () => {
  await page.goto(BASE + '/projects')
  await page.getByText('Page 1 of 2 · 12 projects').waitFor()
  assert((await rowCount('.project-row')) === 10, 'expected 10 projects on page 1')
  await page.getByRole('button', { name: 'Next →' }).click()
  await page.getByText('Page 2 of 2 · 12 projects').waitFor()
  for (const name of ['Zeta 09', 'Zeta 10']) {
    await page.locator('li', { hasText: name }).getByRole('button', { name: 'Delete' }).click()
    await page.locator('li', { hasText: name }).waitFor({ state: 'detached' })
  }
  // Page 2 is now empty, so the app moves back to page 1.
  await page.waitForURL('**/projects?page=1')
  await page.locator('.project-row', { hasText: 'Paging A' }).waitFor()
  assert((await rowCount('.project-row')) === 10, 'expected 10 projects')
  assert((await rowCount('.pagination')) === 0, 'one page should not show page buttons')
})

await check('Pagination: invalid values rejected with a clear message', async () => {
  let res = await apiRequest('GET', '/tasks?per_page=500')
  assert(res.status === 400 && res.data.error.includes('per_page'), 'per_page=500 should be rejected')
  res = await apiRequest('GET', '/projects?page=-1')
  assert(res.status === 400 && res.data.error.includes('page'), 'page=-1 should be rejected')
  res = await apiRequest('GET', '/tasks?page=99')
  assert(res.status === 200 && res.data.tasks.length === 0 && res.data.total === 22, 'page past the end should be empty')
  // Clean up the paging test data.
  const projects = await apiRequest('GET', '/projects?per_page=50')
  for (const project of projects.data.projects) await apiRequest('DELETE', `/projects/${project.id}`)
})

await check('Nonexistent project shows error, not crash', async () => {
  await page.goto(BASE + '/projects/999999')
  await page.getByText('Project not found.').waitFor()
})

await check('Edit page for a missing task shows only an error (no empty form)', async () => {
  await page.goto(BASE + '/tasks/999999/edit')
  await page.getByText('Task not found.').waitFor()
  assert((await page.locator('form').count()) === 0, 'form should not be shown')
  await page.getByRole('link', { name: '← Go back' }).waitFor()
})

await check('Edit page for a missing project shows only an error (no empty form)', async () => {
  await page.goto(BASE + '/projects/999999/edit')
  await page.getByText('Project not found.').waitFor()
  assert((await page.locator('form').count()) === 0, 'form should not be shown')
  await page.getByRole('link', { name: '← Go back' }).waitFor()
})

await check('Logout returns to login and blocks pages', async () => {
  await page.goto(BASE + '/')
  await page.click('text=Log out')
  await page.waitForURL('**/login')
  await page.goto(BASE + '/projects')
  await page.waitForURL('**/login')
})

await check('Demo user cannot see the test user data, and vice versa', async () => {
  await page.fill('input[autocomplete=username]', 'demo')
  await page.fill('input[type=password]', 'demo1234')
  await page.click('button[type=submit]')
  await page.waitForURL(BASE + '/')
  await page.getByRole('heading', { name: 'Overdue (1)' }).waitFor()
  await page.click('nav >> text=Projects')
  await page.getByRole('heading', { name: 'Projects', exact: true }).waitFor()
  await page.locator('.project-row', { hasText: 'Community Garden Website' }).waitFor()
  assert(!(await page.content()).includes('E2E Project'), 'test user data visible to demo')
  assert((await page.locator('.project-row').count()) === 3, 'demo should have exactly 3 projects, got ' + (await page.locator('.project-row').count()))
  await page.click('nav >> text=Tasks')
  await page.getByText('Page 1 of 2 · 12 tasks').waitFor()
})

// Screenshots: desktop then mobile.
const pages = [['today', '/'], ['projects', '/projects'], ['tasks', '/tasks'], ['project', null], ['taskform', '/tasks/new']]
async function shoot(prefix) {
  for (const [name, path] of pages) {
    if (path) await page.goto(BASE + path)
    else {
      await page.goto(BASE + '/projects')
      await page.click('text=Community Garden Website')
    }
    await page.waitForLoadState('networkidle')
    await page.screenshot({ path: `${SHOTS}/${prefix}-${name}.png`, fullPage: true })
  }
}
await check('Desktop screenshots (1280x800)', () => shoot('desktop'))

await check('Mobile layout: no horizontal scrolling (390x844)', async () => {
  await page.setViewportSize({ width: 390, height: 844 })
  for (const path of ['/', '/projects', '/tasks', '/tasks/new']) {
    await page.goto(BASE + path)
    await page.waitForLoadState('networkidle')
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    assert(overflow <= 0, `${path} overflows by ${overflow}px`)
  }
  await shoot('mobile')
})

await check('No browser console errors', async () => {
  assert(consoleErrors.length === 0, consoleErrors.join(' | '))
})

await browser.close()
console.log(results.join('\n'))
console.log(`\n${results.length - failures}/${results.length} passed`)
console.log(`Test account created: ${user}`)
console.log(`Screenshots saved in: ${SHOTS}`)
process.exit(failures ? 1 : 0)
