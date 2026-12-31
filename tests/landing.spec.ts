import { test, expect } from '@playwright/test'

test('landing drafts, uploads, previews, publishing and bilingual persistence', async ({ page, context }) => {
  test.setTimeout(90000)
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.goto('/admin')
  await page.getByLabel('Identifiant', { exact: true }).fill(process.env.E2E_ADMIN_USER || 'admin')
  await page.getByLabel('Mot de passe', { exact: true }).fill(process.env.E2E_ADMIN_PASSWORD || 'EpureLocal2026!')
  await page.getByRole('button', { name: 'Se connecter', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Votre boutique, en un regard.' })).toBeVisible()
  const original = await (await page.request.get('/api/settings/landing/')).json()
  const csrf = (await (await page.request.get('/api/auth/session/')).json()).csrfToken
  const publish = page.getByRole('button', { name: 'Publier la page d’accueil', exact: true })
  const visitor = await context.newPage()
  try {
    await page.getByRole('button', { name: 'Page d’accueil', exact: true }).click()
    await expect(publish).toBeDisabled()
    await expect(page.getByRole('tabpanel')).toHaveCount(1)
    await page.getByLabel('Titre principal · FR', { exact: true }).fill('')
    await page.getByRole('tab', { name: 'Aperçu', exact: true }).click()
    await publish.click()
    await expect(page.getByRole('tab', { name: 'Textes & liens', exact: true })).toHaveAttribute('aria-selected', 'true')
    await expect(page.getByLabel('Titre principal · FR', { exact: true })).toBeFocused()
    await page.getByLabel('Titre principal · FR', { exact: true }).fill('Une saison à votre image')
    await page.getByLabel('Titre principal · العربية', { exact: true }).fill('موسم يعكس أناقتكم')
    await page.getByRole('tab', { name: 'Aperçu', exact: true }).click()
    await expect(page.locator('.landing-preview h1')).toContainText('Une saison à votre image')
    await page.locator('.landing-preview .hero-cta a').click()
    await expect(page).toHaveURL(/\/admin$/)
    await visitor.goto('/')
    await expect(visitor.locator('.landing-hero h1')).toContainText(original.hero.title.fr)
    await page.getByRole('button', { name: 'Annuler les modifications' }).click()
    await page.getByRole('tab', { name: 'Textes & liens', exact: true }).click()
    await expect(page.getByLabel('Titre principal · FR', { exact: true })).toHaveValue(original.hero.title.fr)
    await page.getByLabel('Titre principal · FR', { exact: true }).fill('Une saison à votre image')
    await page.getByLabel('Titre principal · العربية', { exact: true }).fill('موسم يعكس أناقتكم')
    await page.getByRole('tab', { name: 'Photo mobile', exact: true }).click()
    const uploadResponse = page.waitForResponse(r => r.url().endsWith('/api/admin/images/') && r.request().method() === 'POST')
    await page.getByLabel('Importer la photo mobile').setInputFiles({
      name: 'landing.png', mimeType: 'image/png',
      buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAwAAAAMCAIAAADZF8uwAAAAFklEQVR4nGPMaYhkIASYCKoYVTQAigBH3wFdy/GlCwAAAABJRU5ErkJggg==', 'base64'),
    })
    const uploaded = await uploadResponse
    expect(uploaded.status()).toBe(201)
    const image = (await uploaded.json()).image
    await expect(page.getByLabel('URL de la photo mobile')).toHaveValue(image)
    await page.getByRole('slider', { name: 'Photo mobile (optionnelle) — Cadrage vertical' }).fill('73')
    await page.getByRole('tab', { name: 'Aperçu', exact: true }).click()
    await page.getByRole('button', { name: 'Aperçu mobile', exact: true }).click()
    await expect.poll(() => page.locator('.landing-preview img').evaluate((img: HTMLImageElement) => img.currentSrc)).toContain(image)
    await expect(page.locator('.landing-preview img')).toHaveCSS('object-position', '50% 73%')
    await page.getByLabel('Langue de l’aperçu').selectOption('ar')
    await expect(page.locator('.landing-preview')).toHaveAttribute('dir', 'rtl')
    await expect(page.locator('.landing-preview h1')).toContainText('موسم يعكس أناقتكم')
    await page.getByRole('button', { name: 'Aperçu ordinateur', exact: true }).click()
    await expect.poll(() => page.locator('.landing-preview img').evaluate((img: HTMLImageElement) => img.currentSrc)).toBe(original.hero.image)
    await expect(page.getByRole('button', { name: 'Section après les produits', exact: true })).toHaveCount(0)
    await publish.click()
    await expect(page.locator('.toast')).toContainText('Page d’accueil publiée')
    await expect(publish).toBeDisabled()
    await page.reload()
    await page.getByRole('button', { name: 'Page d’accueil', exact: true }).click()
    await expect(page.getByLabel('Titre principal · FR', { exact: true })).toHaveValue('Une saison à votre image')
    await visitor.reload()
    await expect(visitor.locator('.landing-hero h1')).toContainText('Une saison à votre image')
    await expect(visitor.locator('.landing-editorial, #about')).toHaveCount(0)
    await visitor.setViewportSize({ width: 390, height: 844 })
    await visitor.getByRole('button', { name: 'Passer en arabe' }).click()
    await expect(visitor.locator('.landing-hero h1')).toContainText('موسم يعكس أناقتكم')
    await expect.poll(() => visitor.locator('.landing-hero img').evaluate((img: HTMLImageElement) => img.currentSrc)).toContain(image)
    await expect(visitor.locator('.landing-hero img')).toHaveCSS('object-position', '50% 73%')
    expect(await visitor.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    // Older saved documents must not bring the removed editorial section back.
    const legacy = await (await page.request.get('/api/settings/landing/')).json()
    legacy.editorial.visible = true
    expect((await page.request.put('/api/settings/landing/', { data: legacy, headers: { 'X-CSRFToken': csrf } })).ok()).toBe(true)
    await visitor.reload()
    await expect(visitor.locator('.landing-editorial')).toHaveCount(0)
    expect(errors).toEqual([])
  } finally {
    const restored = await page.request.put('/api/settings/landing/', { data: original, headers: { 'X-CSRFToken': csrf } })
    expect(restored.ok()).toBe(true)
    await visitor.close()
  }
})

test('rendered storefront has no builder marks, fake rating or decorative carousel', async ({ page }, testInfo) => {
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 })
    for (const lang of ['fr', 'ar']) {
      await page.goto('/')
      await page.evaluate(language => localStorage.setItem('epure-lang', JSON.stringify(language)), lang)
      await page.reload()
      await expect(page.locator('html')).toHaveAttribute('lang', lang)
      await expect(page.locator('.landing-hero img')).toBeVisible()
      await expect(page).toHaveTitle('MT_LUXE — ACCESSORIES & BAGS')
      await expect(page.locator('.site-header .brand-lettering strong')).toHaveText('MT_LUXE')
      await expect(page.locator('.site-header .brand-lettering small')).toHaveText('ACCESSORIES & BAGS')
      expect(await page.locator('.site-header .brand-lockup img').evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true)
      await expect(page.locator('.landing-hero .button.primary')).toHaveCSS('background-color', 'rgb(50, 16, 56)')
      await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#321038')
      await expect(page.locator('canvas, .announcement, .hero-social-proof, .avatar-stack, .hero-image-dots, .landing-editorial, #about, a[href*="#about"]')).toHaveCount(0)
      await expect(page.locator('body')).not.toContainText(/épure|إيبور/i)
      await expect(page.locator('body')).not.toContainText(/4\.9\/5|01 \/ 03|built with AI|made with AI|lovable|bolt\.new|v0\.dev|lorem ipsum/i)
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
      await page.evaluate(async () => {
        await document.fonts.ready
        await Promise.all(Array.from(document.images).map(image => {
          image.loading = 'eager'
          return image.decode().catch(() => {})
        }))
      })
      await page.screenshot({ path: testInfo.outputPath(`home-${width}-${lang}.png`), fullPage: true })
    }
  }
})
