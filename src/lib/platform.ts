export type Platform = 'ios' | 'android'

// Add ?os=ios or ?os=android to the address to test either look on a desktop browser
export function getPlatform(): Platform {
  const forced = new URLSearchParams(window.location.search).get('os')
  if (forced === 'ios' || forced === 'android') return forced

  const ua = navigator.userAgent
  const isIos =
    /iPhone|iPad|iPod/.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  return isIos ? 'ios' : 'android'
}
