import { expect, test } from '@playwright/test'

test('unavailable photos use a branded fallback without broken image icons', async ({ page }) => {
  await page.route('https://images.unsplash.com/**', route => route.abort())
  await page.goto('/')
  await expect(page.locator('.landing-hero img')).toHaveClass(/image-unavailable/)
  await expect.poll(() => page.locator('.landing-hero img').evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0)
  const photo = page.locator('.product-image-button img').first()
  await photo.scrollIntoViewIfNeeded()
  await expect(photo).toHaveClass(/image-unavailable/)
  await expect(photo).toHaveAttribute('alt', /Photo indisponible/)
})

test('service worker never caches API navigations as the application shell', async ({ page }) => {
  await page.goto('/')
  test.skip(await page.evaluate(() => !('serviceWorker' in navigator)), 'Service workers need a secure origin.')
  await page.evaluate(async () => {
    await navigator.serviceWorker.register('/sw.js')
    await navigator.serviceWorker.ready
  })
  await page.reload()
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true)
  await page.goto('/api/auth/session/')
  const cached = await page.evaluate(async () => {
    const names = await caches.keys()
    const keys = (await Promise.all(names.map(async name => (await (await caches.open(name)).keys()).map(request => new URL(request.url).pathname)))).flat()
    return { keys, shell: await (await caches.match('/'))?.text() }
  })
  expect(cached.keys.some(path => path.startsWith('/api/'))).toBe(false)
  expect(cached.shell?.toLowerCase()).toContain('<!doctype html>')
})

test('an unavailable API never displays bundled sample products', async ({ page }) => {
  await page.route('**/api/products/', route => route.abort())
  await page.goto('/')
  await expect(page.locator('.catalog-status')).toContainText('momentanément indisponible')
  await expect(page.locator('.product-card')).toHaveCount(0)
  await page.unroute('**/api/products/')
  await page.getByRole('button', { name: 'Réessayer', exact: true }).click()
  await expect(page.locator('.product-card').first()).toBeVisible()
})

test('published business details and policies reach the bilingual storefront', async ({ page }) => {
  const session = await (await page.request.get('/api/auth/session/')).json()
  const login = await page.request.post('/api/auth/login/', {
    data: { username: process.env.E2E_ADMIN_USER || 'admin', password: process.env.E2E_ADMIN_PASSWORD || 'EpureLocal2026!' },
    headers: { 'X-CSRFToken': session.csrfToken },
  })
  expect(login.ok()).toBe(true)
  const headers = { 'X-CSRFToken': (await login.json()).csrfToken }
  const original = await (await page.request.get('/api/settings/profile/')).json()
  const violations: string[] = []
  page.on('console', message => {
    if (/violates.*Content Security Policy/i.test(message.text())) violations.push(message.text())
  })
  try {
    await page.goto('/admin')
    await page.getByRole('button', { name: 'Catégories & livraison' }).click()
    await page.getByRole('tab', { name: 'Coordonnées', exact: true }).click()
    const form = page.getByRole('tabpanel')
    await form.getByLabel('Nom légal de l’entreprise').fill('MT_LUXE E2E')
    await form.getByLabel('Adresse professionnelle').fill('Adresse de test, Alger')
    await form.getByLabel('Email de contact').fill('e2e@example.com')
    await form.getByLabel('Téléphone de contact').fill('0612345678')
    await page.getByRole('tab', { name: 'Conditions de vente', exact: true }).click()
    await expect(page.getByRole('tabpanel')).toHaveCount(1)
    await form.getByLabel('Délais et zones de livraison · FR').fill('Livraison E2E sur confirmation.')
    await form.getByLabel('Délais et zones de livraison · العربية').fill('توصيل تجريبي بعد التأكيد.')
    await form.getByLabel('Conditions de retour et d’échange · FR').fill('Conditions E2E de retour.')
    await form.getByLabel('Conditions de retour et d’échange · العربية').fill('شروط تجريبية للإرجاع.')
    await page.getByRole('tab', { name: 'Coordonnées', exact: true }).click()
    await expect(form.getByLabel('Nom légal de l’entreprise')).toHaveValue('MT_LUXE E2E')
    await page.getByRole('tab', { name: 'Conditions de vente', exact: true }).click()
    await form.getByRole('button', { name: 'Enregistrer les informations' }).click()
    await expect(page.getByText('Informations de la boutique enregistrées.', { exact: true })).toBeVisible()
    await page.goto('/')
    await expect(page.locator('footer a[href="mailto:e2e@example.com"]')).toBeVisible()
    await expect(page.locator('footer a[href="tel:0612345678"]')).toBeVisible()
    await page.getByRole('button', { name: 'Livraison & paiement', exact: true }).click()
    await expect(page.getByRole('dialog')).toContainText('Livraison E2E sur confirmation.')
    await page.keyboard.press('Escape')
    await page.getByRole('button', { name: 'Retours & échanges', exact: true }).click()
    await expect(page.getByRole('dialog')).toContainText('Conditions E2E de retour.')
    await page.keyboard.press('Escape')
    await page.getByRole('button', { name: 'Confidentialité', exact: true }).click()
    await expect(page.getByRole('dialog')).toContainText('Vos données de commande')
    await page.keyboard.press('Escape')
    await page.evaluate(() => localStorage.setItem('epure-lang', JSON.stringify('ar')))
    await page.reload()
    await page.getByRole('button', { name: 'الإرجاع والاستبدال', exact: true }).click()
    await expect(page.getByRole('dialog')).toContainText('شروط تجريبية للإرجاع.')
    expect(violations).toEqual([])
  } finally {
    expect((await page.request.put('/api/settings/profile/', { data: original, headers })).ok()).toBe(true)
  }
})

test('a lost checkout response can be retried without creating another order', async ({ page }) => {
  const session = await (await page.request.get('/api/auth/session/')).json()
  const login = await page.request.post('/api/auth/login/', {
    data: { username: process.env.E2E_ADMIN_USER || 'admin', password: process.env.E2E_ADMIN_PASSWORD || 'EpureLocal2026!' },
    headers: { 'X-CSRFToken': session.csrfToken },
  })
  expect(login.ok()).toBe(true)
  const headers = { 'X-CSRFToken': (await login.json()).csrfToken }
  let orderId: number | undefined
  let reference = ''
  let originalKey = ''
  try {
    await page.goto('/')
    await page.locator('.product-title').first().click()
    await page.locator('.size-options').getByRole('button', { name: 'M', exact: true }).click()
    await page.getByRole('button', { name: 'Ajouter au panier', exact: true }).click()
    await page.getByRole('button', { name: 'Passer ma commande' }).click()
    await page.getByLabel('Prénom', { exact: true }).fill('Retry')
    await page.getByLabel('Nom', { exact: true }).fill('E2E')
    await page.getByRole('textbox', { name: 'Numéro de téléphone' }).fill('0612345678')
    await page.getByRole('textbox', { name: 'Adresse de livraison' }).fill('12 Rue des Tests, Alger')
    await page.route('**/api/orders/', async route => {
      originalKey = route.request().headers()['idempotency-key']
      const response = await route.fetch()
      expect(response.status()).toBe(201)
      const created = await response.json()
      orderId = created.id; reference = created.reference
      await route.abort('failed')
    }, { times: 1 })
    await page.getByRole('button', { name: 'Confirmer ma commande', exact: true }).click()
    await expect(page.getByRole('alert')).toContainText('Connexion')
    await expect(page.getByRole('button', { name: 'Confirmer ma commande', exact: true })).toBeEnabled()
    const response = page.waitForResponse(r => r.url().endsWith('/api/orders/') && r.request().method() === 'POST')
    await page.getByRole('button', { name: 'Confirmer ma commande', exact: true }).click()
    const retried = await response
    expect(retried.status()).toBe(200)
    expect(retried.request().headers()['idempotency-key']).toBe(originalKey)
    await expect(page.locator('.copy-reference')).toHaveText(reference)
    expect(await page.evaluate(() => sessionStorage.getItem('mt-luxe-checkout-attempt'))).toBeNull()
  } finally {
    if (orderId) expect((await page.request.patch(`/api/admin/orders/${orderId}/`, { data: { status: 'cancelled' }, headers })).ok()).toBe(true)
  }
})
