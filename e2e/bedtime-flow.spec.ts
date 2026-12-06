import { expect, test } from '@playwright/test'
import type { Locator, Page } from '@playwright/test'

test.use({ viewport: { width: 390, height: 844 } })

function seedYesterday() {
  const yesterday = new Date(Date.now() + 9 * 3600_000 - 86400_000).toISOString().slice(0, 10)
  const sets = [0, 1, 2].map((index) => ({ id: `y${index}`, date: yesterday, exerciseId: 'preset-chest-bench-press', weightKg: 60, reps: 8, createdAt: `${yesterday}T12:0${index}:00Z` }))
  if (localStorage.getItem('habit-tracker:workout-sets:v1') === null) {
    localStorage.setItem('habit-tracker:workout-sets:v1', JSON.stringify({ sets }))
    localStorage.setItem('habit-tracker:cardio:v1', JSON.stringify({ sessions: [{ id: 'c', date: yesterday, type: 'ウォーキング', minutes: 20, createdAt: `${yesterday}T12:00:00Z` }] }))
    localStorage.setItem('habit-tracker:study-time:v1', JSON.stringify({ [yesterday]: { shadoten: 15, spiful: 10 } }))
  }
}

async function screenshot(page: Page, name: string, target: Locator) {
  if (!process.env.SCREENSHOT_DIR) return
  await target.evaluate((element) => element.scrollIntoView({ block: 'start', behavior: 'instant' }))
  await page.screenshot({ path: `${process.env.SCREENSHOT_DIR}/${name}.png` })
}

test('寝る前：筋トレ3セット・有酸素・英語2つを片手5タップで記録できる', async ({ page }) => {
  await page.addInitScript(seedYesterday)
  await page.goto('./')
  let taps = 0
  async function tap(target: Locator) {
    await target.scrollIntoViewIfNeeded()
    const box = (await target.boundingBox())!
    expect(box.height).toBeGreaterThanOrEqual(44)
    await target.tap()
    taps++
  }
  const workout = page.getByRole('region', { name: '今日の筋トレ' })
  const cardio = page.getByRole('region', { name: '有酸素運動' })
  const english = page.getByRole('region', { name: '今日の英語学習' })
  await screenshot(page, 'workout', workout)
  await screenshot(page, 'cardio', cardio)
  await screenshot(page, 'english', english)

  await expect(workout.getByLabel('種目')).toHaveValue('preset-chest-bench-press')
  for (let index = 0; index < 3; index++) await tap(workout.getByRole('button', { name: '前回と同じ' }))
  await expect(workout.getByRole('list', { name: 'ベンチプレスのセット' }).getByRole('listitem')).toHaveCount(3)
  await expect(cardio.getByText('前回（')).toContainText('ウォーキング · 20分')
  await tap(cardio.getByRole('button', { name: '前回と同じ' }))
  await expect(cardio.getByRole('list', { name: '今日の有酸素運動' })).toContainText('ウォーキング · 20分')
  await expect(english.getByText('前回（')).toContainText('シャドテン 15分・スピフル 10分')
  await tap(english.getByRole('button', { name: '前回と同じ' }))
  await expect(english.getByLabel('シャドテン（分）')).toHaveValue('15')
  await expect(english.getByLabel('スピフル（分）')).toHaveValue('10')
  await expect(english.getByRole('button', { name: '前回と同じ' })).toHaveCount(0)
  expect(taps).toBe(5)
  await expect(page.getByRole('region', { name: '今日の記録' })).toContainText('達成済み')
  await screenshot(page, 'done', english)

  await page.reload()
  const today = new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10)
  const stored = await page.evaluate(() => ({
    sets: JSON.parse(localStorage.getItem('habit-tracker:workout-sets:v1')!).sets,
    cardio: JSON.parse(localStorage.getItem('habit-tracker:cardio:v1')!).sessions,
    study: JSON.parse(localStorage.getItem('habit-tracker:study-time:v1')!),
  }))
  expect(stored.sets).toHaveLength(6)
  expect(stored.cardio.filter((session: { date: string }) => session.date === today)).toMatchObject([{ type: 'ウォーキング', minutes: 20 }])
  expect(stored.study[today]).toEqual({ shadoten: 15, spiful: 10 })
})

test('英語の前回と同じは今日まだ入れていないサービスだけを埋め、デモでは実データを使わない', async ({ page }) => {
  await page.addInitScript(seedYesterday)
  await page.goto('./')
  const english = page.getByRole('region', { name: '今日の英語学習' })
  await english.getByLabel('シャドテン（分）').fill('30')
  await english.getByRole('button', { name: 'シャドテンを保存' }).tap()
  await expect(english.getByText('前回（')).toHaveText(/：スピフル 10分$/)
  await english.getByLabel('シャドテン（分）').fill('35')
  await english.getByRole('button', { name: '前回と同じ' }).tap()
  await expect(english.getByLabel('シャドテン（分）')).toHaveValue('35')
  await expect(english.getByLabel('スピフル（分）')).toHaveValue('10')

  await page.evaluate(() => localStorage.removeItem('habit-tracker:study-time:v1'))
  await page.reload()
  await page.evaluate(() => localStorage.setItem('habit-tracker:study-time:v1', JSON.stringify({ '2000-01-01': { shadoten: 15, spiful: 10 } })))
  await page.reload()
  await expect(english.getByText('前回（')).toContainText('シャドテン 15分・スピフル 10分')
  const today = new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10)
  await page.evaluate((day) => {
    const days = JSON.parse(localStorage.getItem('habit-tracker:study-time:v1')!)
    localStorage.setItem('habit-tracker:study-time:v1', JSON.stringify({ ...days, [day]: { shadoten: 40 } }))
  }, today)
  await english.getByRole('button', { name: '前回と同じ' }).tap()
  expect(await page.evaluate((day) => JSON.parse(localStorage.getItem('habit-tracker:study-time:v1')!)[day], today)).toEqual({ shadoten: 40, spiful: 10 })

  await page.goto('./?demo=1')
  await expect(page.getByRole('region', { name: '今日の筋トレ' }).getByLabel('種目')).toHaveValue('preset-legs-squat')
  await expect(page.getByRole('region', { name: '有酸素運動' }).getByText('前回（')).toContainText('ウォーキング · 20分 · 1.5 km')
  await expect(english.getByRole('button', { name: '前回と同じ' })).toHaveCount(0)
})
