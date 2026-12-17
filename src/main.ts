import * as Core from './core/index'
import { KanoPWA } from './pwa.mjs'
import { PUBLIC_CONFIG } from './public-config'

const isTestOrigin = location.protocol === 'file:' || ['localhost','127.0.0.1'].includes(location.hostname)
if (isTestOrigin) {
  // Local regression diagnostics. Not exported on the hosted service.
  Object.defineProperties(globalThis, { KanoCore: {value: Core}, KanoPWA: {value: KanoPWA} })
}
const revealRecovery = () => {
  const link = document.getElementById('boot-recovery-link')
  if (link && KanoPWA.getState().hosted) link.hidden = false
}
const timer = setTimeout(revealRecovery, 12000)
async function start() {
  if (new URLSearchParams(location.hash.slice(1)).has('kano_share')) {
    const { mountGuest } = await import('./share-guest.mjs')
    mountGuest()
  } else {
    const { mountWorkspace } = await import('./app.mjs')
    const demo = isTestOrigin && location.protocol === 'http:' && new URLSearchParams(location.search).get('account-demo') === '1'
    const accountConfig = demo ? {url:location.origin+'/__kano_demo',key:'kano-local-demo',demo:true} : location.protocol === 'https:' ? PUBLIC_CONFIG : null
    if (accountConfig) {
      const { mountAccountGateway } = await import('./account-gateway.mjs')
      await mountAccountGateway(accountConfig,mountWorkspace)
    } else await mountWorkspace()
  }
}
start().then(()=>clearTimeout(timer)).catch(error=>{
  clearTimeout(timer)
  console.error('Kano startup failed', error)
  revealRecovery()
  const boot = document.querySelector('#boot-screen span:last-of-type')
  if (boot) boot.textContent = 'Kano could not open. Your saved workspace has not been cleared.'
})
