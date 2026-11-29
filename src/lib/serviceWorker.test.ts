import { afterEach, expect, it, vi } from 'vitest'
import { registerServiceWorker } from './serviceWorker'

afterEach(() => vi.unstubAllGlobals())

function setup(search = '', controlled = true) {
  const reload = vi.fn()
  const window = Object.assign(new EventTarget(), { location: { search, reload } })
  const document = Object.assign(new EventTarget(), { visibilityState: 'visible' })
  const registration = { update: vi.fn(async () => {}) }
  const serviceWorker = Object.assign(new EventTarget(), {
    controller: controlled ? {} : null,
    register: vi.fn(async () => registration),
  })
  vi.stubGlobal('window', window)
  vi.stubGlobal('document', document)
  vi.stubGlobal('navigator', { serviceWorker })
  registerServiceWorker()
  return {
    document,
    reload,
    changeController() {
      serviceWorker.controller = {}
      serviceWorker.dispatchEvent(new Event('controllerchange'))
    },
    setVisibility(visibilityState: 'visible' | 'hidden') {
      document.visibilityState = visibilityState
      document.dispatchEvent(new Event('visibilitychange'))
    },
  }
}

it.each(['pointerdown', 'keydown', 'input'])('defers after %s until the next visible resume', (event) => {
  const app = setup()
  app.document.dispatchEvent(new Event(event))
  app.changeController()
  expect(app.reload).not.toHaveBeenCalled()
  app.setVisibility('hidden')
  expect(app.reload).not.toHaveBeenCalled()
  app.setVisibility('visible')
  app.changeController()
  expect(app.reload).toHaveBeenCalledTimes(1)
})

it('reloads immediately on upgrade if there has been no interaction', () => {
  const app = setup()
  app.changeController()
  expect(app.reload).toHaveBeenCalledTimes(1)
})

it('does not reload on first install', () => {
  const app = setup('', false)
  app.changeController()
  expect(app.reload).not.toHaveBeenCalled()
})

it('never auto-reloads demo mode, even after resuming', () => {
  const app = setup('?demo=1')
  app.changeController()
  app.setVisibility('hidden')
  app.setVisibility('visible')
  expect(app.reload).not.toHaveBeenCalled()
})
