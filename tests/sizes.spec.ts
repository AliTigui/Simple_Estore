import { expect, test } from '@playwright/test'

test('size quantities per color disable sold-out choices and follow checkout, delivery and return', async ({ page }, testInfo) => {
  const session = await (await page.request.get('/api/auth/session/')).json()
  const login = await page.request.post('/api/auth/login/', {
    data: { username: process.env.E2E_ADMIN_USER || 'admin', password: process.env.E2E_ADMIN_PASSWORD || 'EpureLocal2026!' },
    headers: { 'X-CSRFToken': session.csrfToken },
  })
  expect(login.ok()).toBe(true)
  const headers = { 'X-CSRFToken': (await login.json()).csrfToken }
  let productId: number | undefined
  let orderId: number | undefined
  let delivered = false
  try {
    await page.goto('/admin')
    await page.getByRole('button', { name: 'Ajouter un produit', exact: true }).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel('Nom en français', { exact: true }).fill('Tailles E2E')
    await dialog.getByLabel('Nom en arabe', { exact: true }).fill('مقاسات تجريبية')
    await dialog.getByLabel('Description en français', { exact: true }).fill('Quantités par taille et couleur.')
    await dialog.getByLabel('Description en arabe', { exact: true }).fill('الكميات حسب المقاس واللون.')
    await dialog.getByLabel('URL de la photo').fill('https://example.com/sizes.jpg')
    await dialog.getByRole('button', { name: 'TU', exact: true }).click()
    for (const size of ['M', 'XL', 'XXL']) await dialog.getByRole('button', { name: size, exact: true }).click()
    await dialog.getByLabel('Gérer le stock par taille', { exact: true }).check()
    await dialog.getByLabel('Nom français de la couleur', { exact: true }).fill('Noir')
    await dialog.getByLabel('Nom arabe de la couleur', { exact: true }).fill('أسود')
    await dialog.locator('input[type="color"]').fill('#000000')
    await dialog.getByLabel('Stock M — Noir', { exact: true }).fill('1')
    await dialog.getByLabel('Stock XXL — Noir', { exact: true }).fill('2')
    await expect(dialog.getByLabel('Stock XL — Noir', { exact: true })).toHaveValue('0')
    await dialog.getByRole('button', { name: 'Ajouter une couleur', exact: true }).click()
    const row = dialog.locator('.editor-color-row').nth(1)
    await row.getByLabel('Nom français de la couleur', { exact: true }).fill('Blanc')
    await row.getByLabel('Nom arabe de la couleur', { exact: true }).fill('أبيض')
    await row.locator('input[type="color"]').fill('#ffffff')
    await dialog.getByLabel('Stock XL — Blanc', { exact: true }).fill('3')
    await expect(dialog.getByLabel('Stock total (calculé)')).toHaveValue('6')
    await page.setViewportSize({ width: 390, height: 844 })
    await dialog.locator('.size-stock-grid').first().scrollIntoViewIfNeeded()
    expect(await dialog.evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true)
    await page.screenshot({ path: testInfo.outputPath('size-stock-admin-mobile.png'), animations: 'disabled' })
    const saving = page.waitForResponse(r => r.url().endsWith('/api/products/') && r.request().method() === 'POST')
    await dialog.getByRole('button', { name: 'Enregistrer le produit' }).click()
    const saved = await saving
    expect(saved.status()).toBe(201)
    const product = await saved.json()
    productId = product.id
    expect(product.colors[0].size_stock).toEqual({ M: 1, XL: 0, XXL: 2 })
    await page.goto(`/produit/${productId}/tailles-e2e`)
    const sizes = page.locator('.size-options')
    const colors = page.locator('.color-options')
    await expect(sizes.getByRole('button', { name: 'XL', exact: true })).toBeDisabled()
    await expect(sizes.getByRole('button', { name: 'XL', exact: true })).toContainText('Épuisé')
    await sizes.getByRole('button', { name: 'XXL', exact: true }).click()
    await colors.getByRole('button', { name: 'Blanc', exact: true }).click()
    await expect(sizes.getByRole('button', { name: 'XXL', exact: true })).toBeDisabled()
    await expect(sizes.getByRole('button', { name: 'XXL', exact: true })).toHaveAttribute('aria-pressed', 'false')
    await sizes.getByRole('button', { name: 'XL', exact: true }).click()
    await colors.getByRole('button', { name: 'Noir', exact: true }).click()
    await expect(sizes.getByRole('button', { name: 'XL', exact: true })).toHaveAttribute('aria-pressed', 'false')
    await sizes.getByRole('button', { name: 'XXL', exact: true }).click()
    await page.getByRole('button', { name: 'Augmenter', exact: true }).click()
    await expect(page.getByRole('button', { name: 'Augmenter', exact: true })).toBeDisabled()
    await page.getByRole('button', { name: 'Ajouter au panier', exact: true }).click()
    await expect(page.getByRole('dialog').getByRole('button', { name: 'Augmenter', exact: true })).toBeDisabled()

    // Refreshing a saved cart must detect a reduction in this specific size.
    const reduced = structuredClone(product.colors)
    reduced[0].size_stock.XXL = 1
    expect((await page.request.patch(`/api/products/${productId}/`, { headers, data: { colors: reduced } })).ok()).toBe(true)
    await page.reload()
    await page.getByRole('button', { name: 'Panier (2)', exact: true }).click()
    await expect(page.getByRole('dialog')).toContainText('Stock ou option indisponible')
    await expect(page.getByRole('button', { name: 'Passer ma commande' })).toBeDisabled()
    expect((await page.request.patch(`/api/products/${productId}/`, { headers, data: { colors: product.colors } })).ok()).toBe(true)
    await page.reload()
    await page.getByRole('button', { name: 'Panier (2)', exact: true }).click()
    await page.getByRole('button', { name: 'Passer ma commande' }).click()
    await page.getByLabel('Prénom', { exact: true }).fill('Tailles')
    await page.getByLabel('Nom', { exact: true }).fill('E2E')
    await page.getByRole('textbox', { name: 'Numéro de téléphone' }).fill('0612345678')
    await page.getByRole('textbox', { name: 'Adresse de livraison' }).fill('12 Rue des Tests, Alger')
    const checkout = page.waitForResponse(r => r.url().endsWith('/api/orders/') && r.request().method() === 'POST')
    await page.getByRole('button', { name: 'Confirmer ma commande', exact: true }).click()
    const response = await checkout
    expect(response.status()).toBe(201)
    orderId = (await response.json()).id
    await page.goto(`/produit/${productId}/tailles-e2e`)
    await expect(sizes.getByRole('button', { name: 'XXL', exact: true })).toBeDisabled()
    await expect(sizes.getByRole('button', { name: 'M', exact: true })).toBeEnabled()
    expect((await page.request.patch(`/api/admin/orders/${orderId}/`, { headers, data: { status: 'delivered' } })).ok()).toBe(true)
    delivered = true
    const afterDelivery = await (await page.request.get(`/api/products/${productId}/`)).json()
    expect(afterDelivery.colors[0].size_stock).toEqual({ M: 1, XL: 0, XXL: 0 })
    expect((await page.request.patch(`/api/admin/orders/${orderId}/`, { headers, data: { status: 'returned' } })).ok()).toBe(true)
    await page.getByRole('button', { name: 'Passer en arabe' }).click()
    await page.reload()
    await expect(sizes.getByRole('button', { name: 'XXL', exact: true })).toBeEnabled()
    await expect(sizes.getByRole('button', { name: 'XL', exact: true })).toBeDisabled()
    await expect(sizes.getByRole('button', { name: 'XL', exact: true })).toContainText('نفدت الكمية')
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    await sizes.scrollIntoViewIfNeeded()
    await page.screenshot({ path: testInfo.outputPath('sold-out-size-ar-mobile.png'), animations: 'disabled' })
  } finally {
    if (orderId) expect((await page.request.patch(`/api/admin/orders/${orderId}/`, { headers, data: { status: delivered ? 'returned' : 'cancelled' } })).ok()).toBe(true)
    if (productId) expect((await page.request.delete(`/api/products/${productId}/`, { headers })).ok()).toBe(true)
  }
})
