import { createServer } from 'node:http'
import { expect, test as base } from '@playwright/test'
import type { Page } from '@playwright/test'

const test = base.extend<{ deployment: { url: string; deploy: () => void } }>({
  deployment: async ({ baseURL }, runWithDeployment) => {
    let deployed = false
    const server = createServer(async (request, response) => {
      const url = new URL(request.url!, baseURL)
      const asset = await fetch(url)
      response.statusCode = asset.status
      response.setHeader('Content-Type', asset.headers.get('content-type') ?? 'application/octet-stream')
      if (url.pathname.endsWith('/sw.js')) {
        response.setHeader('Cache-Control', 'max-age=600')
        const worker = await asset.text()
        response.end(deployed ? worker.replace(/(url:"index\.html",revision:")[^"]+/, '$1next-version') : worker)
      } else if (deployed && asset.headers.get('content-type')?.includes('text/html')) {
        response.end((await asset.text()).replace('</title>', '（更新後）</title>'))
      } else {
        response.end(Buffer.from(await asset.arrayBuffer()))
      }
    })
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    const address = server.address()
    if (!address || typeof address === 'string') throw new Error('PWAテストサーバーのポートを取得できませんでした')

    try {
      await runWithDeployment({ url: `http://127.0.0.1:${address.port}/habit-tracker/`, deploy: () => { deployed = true } })
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()))
    }
  },
})

async function open(page: Page, url: string) {
  let navigations = 0
  page.on('framenavigated', (frame) => {
    if (frame === page.mainFrame()) navigations++
  })
  await page.goto(url)
  await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller?.state)).toBe('activated')
  await expect(page).toHaveTitle('習慣トラッカー')
  expect(navigations).toBe(1)
  return {
    navigations: () => navigations,
    controller: await page.evaluateHandle(() => navigator.serviceWorker.controller),
  }
}

async function setVisibility(page: Page, visibility: 'visible' | 'hidden') {
  await page.evaluate((value) => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, value })
    document.dispatchEvent(new Event('visibilitychange'))
  }, visibility)
}

test('入力中のPWAは再読み込みせず、次の復帰で新しい版に一度だけ切り替わる', async ({ page, deployment }) => {
  const app = await open(page, deployment.url)
  const minutes = page.getByRole('region', { name: '有酸素運動', exact: true }).getByLabel('時間（分）')
  await minutes.fill('27')

  deployment.deploy()
  await page.evaluate(async () => { await (await navigator.serviceWorker.ready).update() })
  await expect.poll(() => app.controller.evaluate((previous) => navigator.serviceWorker.controller !== previous)).toBe(true)
  await expect(minutes).toHaveValue('27')
  expect(app.navigations()).toBe(1)

  await setVisibility(page, 'hidden')
  await setVisibility(page, 'visible')
  await expect(page).toHaveTitle('習慣トラッカー（更新後）')
  expect(app.navigations()).toBe(2)
})

test('復帰時に更新を取得してもデモのURLとメモリ内の記録を維持する', async ({ page, deployment }) => {
  const url = deployment.url + '?demo=1'
  const app = await open(page, url)
  const card = page.getByRole('region', { name: '有酸素運動', exact: true })
  await card.getByLabel('時間（分）').fill('15')
  await card.getByRole('button', { name: '有酸素運動を保存' }).click()
  await expect(card.getByRole('list')).toContainText('ランニング · 15分')

  await setVisibility(page, 'hidden')
  deployment.deploy()
  await setVisibility(page, 'visible')
  await expect.poll(() => app.controller.evaluate((previous) => navigator.serviceWorker.controller !== previous)).toBe(true)
  await expect(page).toHaveURL(url)
  await expect(page.getByTestId('demo-banner')).toBeVisible()
  await expect(card.getByRole('list')).toContainText('ランニング · 15分')
  expect(app.navigations()).toBe(1)
})
