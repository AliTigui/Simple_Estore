let current: { payload: string; key: string } | null = null
const storageKey = 'mt-luxe-checkout-attempt'

export function checkoutKey(payload: unknown) {
  const serialized = JSON.stringify(payload)
  if (!current) {
    try { current = JSON.parse(sessionStorage.getItem(storageKey) || 'null') } catch { /* Private browsing can disable storage. */ }
  }
  if (current?.payload !== serialized || !current?.key) {
    current = { payload: serialized, key: crypto.randomUUID() }
  }
  try { sessionStorage.setItem(storageKey, JSON.stringify(current)) } catch { /* Keep the in-memory retry key. */ }
  return current.key
}

export function clearCheckoutAttempt() {
  current = null
  try { sessionStorage.removeItem(storageKey) } catch { /* Storage may be unavailable. */ }
}
