import { createServer } from 'node:http'
import { expect, test } from '@playwright/test'

test('PWAを開き直すと最新バージョンに一度だけ切り替わり、デモのURLを維持する', async ({ page, baseURL }) => {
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
    const url = `http://127.0.0.1:${address.port}/habit-tracker/?demo=1`
    let navigations = 0
    page.on('framenavigated', (frame) => {
      if (frame === page.mainFrame()) navigations++
    })
    await page.goto(url)
    await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller?.state)).toBe('activated')
    await expect(page).toHaveTitle('習慣トラッカー')
    expect(navigations).toBe(1)

    await page.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' })
      document.dispatchEvent(new Event('visibilitychange'))
    })
    deployed = true
    await page.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' })
      document.dispatchEvent(new Event('visibilitychange'))
    })

    await expect(page).toHaveTitle('習慣トラッカー（更新後）')
    await expect(page).toHaveURL(url)
    await expect(page.getByTestId('demo-banner')).toBeVisible()
    expect(navigations).toBe(2)
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()))
  }
})
