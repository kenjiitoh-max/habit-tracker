import { isDemoMode } from './storage'

export function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return

  const { serviceWorker } = navigator
  const demo = isDemoMode()
  let controller = serviceWorker.controller
  let state: 'current' | 'updated' | 'reloading' = 'current'
  let registration: ServiceWorkerRegistration | undefined
  let interacted = false

  function checkForUpdate() {
    if (document.visibilityState !== 'visible' || state === 'reloading') return
    if (state === 'updated') {
      if (interacted) return
      state = 'reloading'
      window.location.reload()
      return
    }
    void registration?.update().catch(() => {})
  }

  serviceWorker.addEventListener('controllerchange', () => {
    const next = serviceWorker.controller
    if (!next || next === controller) return
    if (!demo && controller && state === 'current') {
      state = 'updated'
      checkForUpdate()
    }
    controller = next
  })

  function onShow() {
    if (document.visibilityState !== 'visible') return
    interacted = false
    checkForUpdate()
  }

  if (!demo) {
    for (const event of ['pointerdown', 'keydown', 'input']) {
      document.addEventListener(event, () => { interacted = true }, true)
    }
  }
  document.addEventListener('visibilitychange', onShow)
  window.addEventListener('pageshow', (event) => {
    if (event.persisted) onShow()
  })

  const base = import.meta.env.BASE_URL
  void serviceWorker.register(`${base}sw.js`, { scope: base, updateViaCache: 'none' })
    .then((workerRegistration) => {
      registration = workerRegistration
      checkForUpdate()
    })
    .catch(() => {})
}
