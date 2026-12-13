// WorkFlow browser test: clicks through the real app in Google Chrome.
//
// Before running:  backend running (python app.py), frontend running
// (npm run dev), and demo data loaded (python seed.py).
// Run:  npm run test:e2e        (from the frontend folder)
//
// It creates an account named testerNNNNNN each run. Reset the database
// afterwards if you want to remove those accounts (see README).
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
  await page.waitForURL('**/projects')
  await page.locator('li', { hasText: 'E2E Project' }).getByText('On hold').waitFor()
})

await check('Delete project removes it and its tasks', async () => {
  await page.locator('li', { hasText: 'E2E Project' }).getByRole('button', { name: 'Delete' }).click()
  await page.getByText("You don't have any projects yet").waitFor()
  await page.click('nav >> text=Tasks')
  await page.getByText('No tasks yet.').waitFor()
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
