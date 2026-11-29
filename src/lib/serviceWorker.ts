export function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return

  const { serviceWorker } = navigator
  let controller = serviceWorker.controller
  let state: 'current' | 'updated' | 'reloading' = 'current'
  let registration: ServiceWorkerRegistration | undefined

  function checkForUpdate() {
    if (document.visibilityState !== 'visible' || state === 'reloading') return
    if (state === 'updated') {
      state = 'reloading'
      window.location.reload()
      return
    }
    void registration?.update().catch(() => {})
  }

  serviceWorker.addEventListener('controllerchange', () => {
    const next = serviceWorker.controller
    if (!next || next === controller) return
    if (controller && state === 'current') {
      state = 'updated'
      checkForUpdate()
    }
    controller = next
  })

  document.addEventListener('visibilitychange', checkForUpdate)
  window.addEventListener('pageshow', (event) => {
    if (event.persisted) checkForUpdate()
  })

  const base = import.meta.env.BASE_URL
  void serviceWorker.register(`${base}sw.js`, { scope: base, updateViaCache: 'none' })
    .then((workerRegistration) => {
      registration = workerRegistration
      checkForUpdate()
    })
    .catch(() => {})
}
