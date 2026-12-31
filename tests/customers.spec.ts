import { expect, test, type Page } from '@playwright/test'

async function login(page: Page) {
  const session = await (await page.request.get('/api/auth/session/')).json()
  const response = await page.request.post('/api/auth/login/', {
    data: { username: process.env.E2E_ADMIN_USER || 'admin', password: process.env.E2E_ADMIN_PASSWORD || 'EpureLocal2026!' },
    headers: { 'X-CSRFToken': session.csrfToken },
  })
  expect(response.ok()).toBe(true)
  return { 'X-CSRFToken': (await response.json()).csrfToken }
}

test('private customer history, incidents, blocking and unblocking work in French and mobile Arabic', async ({ page, browser, request }, testInfo) => {
  const headers = await login(page)
  const phone = `077${String(Date.now()).slice(-7)}`
  const internationalPhone = `+213${phone.slice(1)}`
  const guest = await browser.newContext({ baseURL: testInfo.project.use.baseURL })
  const shopper = await guest.newPage()
  let productId: number | undefined
  let customerId: number | undefined
  const orders = new Map<number, string>()
  try {
    const categories = await (await page.request.get('/api/categories/')).json()
    const productResponse = await page.request.post('/api/products/', {
      headers, data: {
        name_fr: 'Sac historique client E2E', name_ar: 'حقيبة سجل العميل',
        description_fr: 'Sac pour vérifier le suivi client.', description_ar: 'حقيبة لاختبار سجل العميل.',
        category: categories[0].id, gender: 'unisex', price: 2500, stock_by_color: true,
        colors: [{ hex: '#000000', name_fr: 'Noir', name_ar: 'أسود', stock: 5 }],
        size_type: 'dimensions', sizes: ['24 * 46 cm'], image: 'https://example.com/bag.jpg',
      },
    })
    expect(productResponse.status()).toBe(201)
    productId = (await productResponse.json()).id
    const payload = {
      first_name: 'Sara', last_name: `Historique${phone}`, phone, address: '12 Rue des Tests, Alger',
      items: [{ product_id: productId, size: '24 * 46 cm', color_hex: '#000000', quantity: 1 }],
    }
    const first = await page.request.post('/api/orders/', { data: payload, headers })
    expect(first.status()).toBe(201)
    const order = await first.json()
    orders.set(order.id, 'cancelled')
    const list = await (await page.request.get(`/api/admin/customers/?search=${phone}`)).json()
    customerId = list.results[0].id
    expect((await request.get(`/api/admin/customers/${customerId}/`)).status()).toBe(403)

    await page.goto('/admin')
    await page.getByRole('button', { name: 'Clients', exact: true }).click()
    await page.getByRole('searchbox', { name: 'Rechercher un client' }).fill(`Historique${phone} Sara`)
    await expect(page.locator('.admin-customers tbody tr')).toHaveCount(1)
    await page.getByRole('button', { name: 'Voir le dossier', exact: true }).click()
    let dialog = page.getByRole('dialog')
    await expect(dialog.locator('.customer-identity')).toContainText(phone)
    await dialog.getByRole('button', { name: 'Gérer la commande', exact: true }).click()
    await page.getByLabel('Statut de la commande').selectOption('shipped')
    await page.getByRole('button', { name: 'Mettre à jour', exact: true }).click()
    orders.set(order.id, 'returned')
    await expect(page.locator('.customer-order-card .status-pill')).toHaveText('En livraison')
    await page.getByRole('button', { name: 'Gérer la commande', exact: true }).click()
    await page.getByLabel('Statut de la commande').selectOption('returned')
    await page.getByLabel('Motif de l’incident').selectOption('refused')
    await page.getByLabel('Note privée sur la commande').fill('Colis refusé lors de la livraison — note privée E2E.')
    await page.getByRole('button', { name: 'Mettre à jour', exact: true }).click()
    await expect(page.locator('.customer-order-card')).toContainText('Colis refusé')
    await expect(page.locator('.customer-statistics > div').filter({ hasText: 'Retournées' }).locator('strong')).toHaveText('1')
    await expect(page.locator('.customer-statistics > div').filter({ hasText: 'Refus signalés' }).locator('strong')).toHaveText('1')
    await page.getByLabel('Évaluation interne').selectOption('watch')
    await page.getByLabel('Notes privées sur le client').fill('Contacter avant expédition. Note privée client E2E.')
    await page.getByRole('button', { name: 'Enregistrer le dossier', exact: true }).click()
    await expect(page.locator('.customer-identity .customer-badge')).toHaveText('À surveiller')
    await page.screenshot({ path: testInfo.outputPath('customer-history-fr-desktop.png') })
    await page.getByRole('button', { name: 'Bloquer ce numéro', exact: true }).click()
    await expect(page.getByRole('button', { name: 'Débloquer ce numéro', exact: true })).toBeVisible()
    await dialog.getByRole('button', { name: 'Fermer', exact: true }).click()
    await page.getByLabel('État du client').selectOption('blocked')
    await page.getByRole('searchbox', { name: 'Rechercher un client' }).fill(internationalPhone)
    await expect(page.locator('.admin-customers tbody tr')).toHaveCount(1)
    await page.getByRole('button', { name: 'Voir le dossier', exact: true }).click()
    await expect(page.getByLabel('Notes privées sur le client')).toHaveValue('Contacter avant expédition. Note privée client E2E.')

    const tracking = await request.post('/api/orders/track/', { data: { reference: order.reference, phone: internationalPhone } })
    const publicOrder = await tracking.json()
    expect(publicOrder).not.toHaveProperty('staff_note')
    expect(publicOrder).not.toHaveProperty('incident_reason')
    expect(JSON.stringify(publicOrder)).not.toContain('privée')

    await shopper.goto(`/produit/${productId}/sac-historique`)
    await shopper.locator('.size-options').getByRole('button', { name: '24 * 46 cm', exact: true }).click()
    await shopper.getByRole('button', { name: 'Ajouter au panier', exact: true }).click()
    await shopper.getByRole('button', { name: 'Passer ma commande', exact: true }).click()
    await shopper.getByLabel('Prénom', { exact: true }).fill('Sara')
    await shopper.getByLabel('Nom', { exact: true }).fill(`Historique${phone}`)
    await shopper.getByRole('textbox', { name: 'Numéro de téléphone' }).fill(internationalPhone)
    await shopper.getByRole('textbox', { name: 'Adresse de livraison' }).fill(payload.address)
    const blocked = shopper.waitForResponse(r => r.url().endsWith('/api/orders/') && r.request().method() === 'POST')
    await shopper.getByRole('button', { name: 'Confirmer ma commande', exact: true }).click()
    expect((await blocked).status()).toBe(403)
    await expect(shopper.getByRole('alert')).toContainText('La boutique ne peut pas accepter de nouvelle commande avec ce numéro.')
    expect((await (await request.get(`/api/products/${productId}/`)).json()).reserved).toBe(0)

    await page.getByRole('dialog').getByRole('button', { name: 'Fermer', exact: true }).click()
    await page.setViewportSize({ width: 390, height: 844 })
    await page.getByRole('button', { name: 'Passer en arabe' }).click()
    await page.getByRole('button', { name: 'عرض الملف', exact: true }).click()
    dialog = page.getByRole('dialog')
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl')
    await expect(page.getByLabel('التقييم الداخلي')).toHaveValue('blocked')
    expect(await dialog.evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    await page.screenshot({ path: testInfo.outputPath('customer-history-ar-mobile.png') })
    await page.getByRole('button', { name: 'إلغاء حظر الرقم', exact: true }).click()
    await expect(page.getByRole('button', { name: 'حظر الرقم', exact: true })).toBeVisible()
    const accepted = shopper.waitForResponse(r => r.url().endsWith('/api/orders/') && r.request().method() === 'POST')
    await shopper.getByRole('button', { name: 'Confirmer ma commande', exact: true }).click()
    const acceptedResponse = await accepted
    expect(acceptedResponse.status()).toBe(201)
    orders.set((await acceptedResponse.json()).id, 'cancelled')
    await expect(shopper.getByRole('heading', { name: 'Votre commande est confirmée' })).toBeVisible()
  } finally {
    await guest.close()
    if (customerId) expect((await page.request.patch(`/api/admin/customers/${customerId}/`, {
      headers, data: { review_status: 'normal', notes: '' },
    })).ok()).toBe(true)
    for (const [id, status] of orders) expect((await page.request.patch(`/api/admin/orders/${id}/`, { headers, data: { status } })).ok()).toBe(true)
    if (productId) expect((await page.request.delete(`/api/products/${productId}/`, { headers })).ok()).toBe(true)
  }
})

test('customer search handles empty results, failed requests and pagination', async ({ page }) => {
  await login(page)
  let fail = true
  await page.route('**/api/admin/customers/?*', async route => {
    const url = new URL(route.request().url())
    if (fail) return route.fulfill({ status: 503, json: { detail: 'Service indisponible pour ce test.' } })
    if (url.searchParams.get('search')) return route.fulfill({ json: { count: 0, next: null, previous: null, results: [] } })
    const second = url.searchParams.get('page') === '2'
    return route.fulfill({ json: {
      count: 21, next: second ? null : '?page=2', previous: second ? '?page=1' : null,
      results: Array.from({ length: second ? 1 : 20 }, (_, index) => ({
        id: second ? 21 : index + 1, first_name: second ? 'Dernier' : `Client ${index + 1}`, last_name: 'Pagination',
        phone: '0612345678', review_status: 'normal', notes: '', total_orders: 1,
        delivered_orders: 1, returned_orders: 0, cancelled_orders: 0, active_orders: 0, refused_orders: 0,
        last_order_at: '2026-12-30T10:00:00Z',
      })),
    } })
  })
  await page.goto('/admin')
  await page.getByRole('button', { name: 'Clients', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('Service indisponible')
  fail = false
  await page.getByRole('button', { name: 'Réessayer', exact: true }).click()
  await expect(page.locator('.admin-customers tbody tr')).toHaveCount(20)
  await expect(page.getByRole('button', { name: 'Précédent', exact: true })).toBeDisabled()
  await page.getByRole('button', { name: 'Suivant', exact: true }).click()
  await expect(page.locator('.admin-customers tbody tr')).toHaveCount(1)
  await expect(page.locator('.admin-customers')).toContainText('Dernier Pagination')
  await expect(page.getByRole('button', { name: 'Suivant', exact: true })).toBeDisabled()
  await page.getByRole('searchbox', { name: 'Rechercher un client' }).fill('Absent')
  await expect(page.getByText('Aucun client trouvé.', { exact: true })).toBeVisible()
})
