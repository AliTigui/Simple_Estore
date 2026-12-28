import { useEffect, useState } from 'react'
import { ArrowRight, ArrowUpRight, Banknote, Check, ChevronDown, Globe2, Heart, Leaf, Menu, PackageCheck, Search, ShieldCheck, ShoppingBag, SlidersHorizontal, Truck, X } from 'lucide-react'
import { useStore } from './store'
import type { Order, Product } from './types'
import { market } from '../shared/market'
import { navigateTo, normalizeSearch, productPath, StoreLink, useLocation } from './navigation'
import { NativeButton } from './components/NativeButton'
import { Modal } from './components/Modal'
import { ProductCard } from './components/ProductCard'
import { ProductPage } from './components/ProductPage'
import { Shop } from './components/Shop'
import { Cart } from './components/Cart'
import { Checkout, Confirmation, Tracking } from './components/Checkout'
import { Admin } from './components/Admin'
import { LandingHero, LandingEditorial } from './components/LandingSections'

type Overlay = 'cart' | 'checkout' | 'tracking' | 'search' | 'favorites' | 'confirmation' | 'delivery' | 'returns' | null

export default function App() {
  const { lang, setLang, t, money, products, categories, count, favorites, toast, setToast, landing } = useStore()
  const location = useLocation()
  const pathname = location.split('?')[0].replace(/\/$/, '') || '/'
  const productMatch = pathname.match(/^\/produit\/(\d+)(?:\/[^/]+)?$/)
  const page = pathname === '/admin' ? 'admin' : pathname === '/boutique' ? 'shop' : productMatch ? 'product' : pathname === '/' ? 'home' : 'missing'
  const gender = page === 'shop' ? new URLSearchParams(location.split('?')[1]).get('collection') || 'all' : 'all'
  const [overlay, setOverlay] = useState<Overlay>(null)
  const [order, setOrder] = useState<Order | null>(null)
  const [query, setQuery] = useState('')
  const [mobileMenu, setMobileMenu] = useState(false)

  useEffect(() => {
    setOverlay(null)
    setMobileMenu(false)
  }, [location])

  useEffect(() => {
    if (page === 'home') document.title = `${landing.hero.title[lang]} ${landing.hero.highlight[lang]} — ${t('Épure Algérie', 'إيبور الجزائر')}`
    if (page === 'admin') document.title = t('Gestion — Épure Algérie', 'الإدارة — إيبور الجزائر')
  }, [page, lang, landing])

  const shop = (nextGender = 'all', onlyNew = false, category = 'all') => {
    const params = new URLSearchParams()
    if (nextGender !== 'all') params.set('collection', nextGender)
    if (onlyNew) params.set('tri', 'new')
    if (category !== 'all') params.set('categorie', category)
    setOverlay(null); setMobileMenu(false)
    navigateTo(`/boutique${params.size ? `?${params}` : ''}`)
  }
  const openProduct = (product: Product) => { setOverlay(null); navigateTo(productPath(product)) }
  const closeAll = () => setOverlay(null)
  const about = () => {
    if (!landing.editorial.visible) { shop(); return }
    navigateTo('/#about', { scroll: false })
    setMobileMenu(false)
    window.requestAnimationFrame(() => document.getElementById('about')?.scrollIntoView({ behavior: 'smooth' }))
  }
  const search = () => {
    setOverlay(null)
    navigateTo(`/boutique${query.trim() ? `?q=${encodeURIComponent(query.trim())}` : ''}`)
  }
  const searchResults = products.filter(p => normalizeSearch(`${p.name_fr} ${p.name_ar} ${p.material_fr} ${p.material_ar}`).includes(normalizeSearch(query))).slice(0, 4)

  return <>
    <a className="skip-link" href="#main">{t('Aller au contenu', 'انتقل إلى المحتوى')}</a>
    <header className="site-header">
      <div className="header-inner container">
        <button className="icon-button mobile-menu-button" aria-label={t('Ouvrir le menu', 'فتح القائمة')} aria-expanded={mobileMenu} onClick={() => setMobileMenu(!mobileMenu)}>{mobileMenu ? <X size={22}/> : <Menu size={22}/>}</button>
        <StoreLink className="wordmark" href="/" aria-label={t('Épure — accueil', 'إيبور — الرئيسية')}>épure<span>.</span></StoreLink>
        <nav className="desktop-nav" aria-label={t('Navigation principale', 'القائمة الرئيسية')}>
          <StoreLink className={page === 'shop' && gender === 'all' ? 'active' : ''} href="/boutique">{t('La boutique', 'المتجر')}</StoreLink>
          <StoreLink className={gender === 'femme' ? 'active' : ''} href="/boutique?collection=femme">{t('Femme', 'نساء')}</StoreLink>
          <StoreLink className={gender === 'homme' ? 'active' : ''} href="/boutique?collection=homme">{t('Homme', 'رجال')}</StoreLink>
          {landing.editorial.visible && <button onClick={about}>{landing.editorial.eyebrow[lang] || t('L’esprit Épure', 'روح إيبور')}</button>}
        </nav>
        <div className="header-actions">
          <button className="language-switch" onClick={() => setLang(lang === 'fr' ? 'ar' : 'fr')} aria-label={t('Passer en arabe', 'التبديل إلى الفرنسية')}><Globe2 size={15}/><span>{t('FR', 'عربي')}</span><ChevronDown size={11}/></button>
          <span className="header-divider"/>
          <button className="icon-button" aria-label={t('Rechercher', 'بحث')} onClick={() => setOverlay('search')}><Search size={20}/></button>
          <button className="icon-button tracking-header" aria-label={t('Suivre ma commande', 'تتبع طلبي')} onClick={() => setOverlay('tracking')}><PackageCheck size={20}/></button>
          <button className="icon-button favorites-header" aria-label={t('Mes favoris', 'المفضلة')} onClick={() => setOverlay('favorites')}><Heart size={20}/>{favorites.length > 0 && <span className="tiny-dot"/>}</button>
          <button className="cart-header" aria-label={`${t('Panier', 'السلة')} (${count})`} onClick={() => setOverlay('cart')}><ShoppingBag size={19}/><span className="cart-label">{t('Panier', 'السلة')}</span><span className="cart-count">{count}</span></button>
        </div>
      </div>
      {mobileMenu && <nav className="mobile-menu">
        <StoreLink href="/boutique">{t('Toute la boutique', 'كل المتجر')}<ArrowUpRight size={18}/></StoreLink>
        <StoreLink href="/boutique?collection=femme">{t('Femme', 'نساء')}<ArrowUpRight size={18}/></StoreLink>
        <StoreLink href="/boutique?collection=homme">{t('Homme', 'رجال')}<ArrowUpRight size={18}/></StoreLink>
        <button onClick={() => { setOverlay('favorites'); setMobileMenu(false) }}>{t('Mes favoris', 'المفضلة')}<Heart size={18}/></button>
        <button onClick={() => { setOverlay('tracking'); setMobileMenu(false) }}>{t('Suivre ma commande', 'تتبع طلبي')}<PackageCheck size={18}/></button>
      </nav>}
    </header>

    {page === 'admin' ? <Admin onBack={() => navigateTo('/')}/> : <main id="main">
      {page === 'shop' ? <Shop onOpen={openProduct}/> : page === 'product' ? <ProductPage id={Number(productMatch![1])} onOpen={openProduct} onAdded={() => setOverlay('cart')}/> : page === 'missing' ? <div className="container empty-state"><Search size={38}/><h1>{t('Cette page s’est éclipsée.', 'هذه الصفحة غير موجودة.')}</h1><StoreLink href="/boutique" className="button primary">{t('Explorer la boutique', 'اكتشف المتجر')}</StoreLink></div> : <>
        <LandingHero content={landing.hero} lang={lang}/>
        <section className="benefits container" aria-label={t('Nos engagements', 'التزاماتنا')}>
          <div><Truck size={21} strokeWidth={1.4}/><span><strong>{t('Livraison partout en Algérie', 'توصيل لجميع أنحاء الجزائر')}</strong><small>{t('Frais précisés dans le suivi', 'رسوم التوصيل في تتبع الطلب')}</small></span></div>
          <div><Banknote size={22} strokeWidth={1.4}/><span><strong>{t('Paiement à la livraison', 'الدفع عند الاستلام')}</strong><small>{t('En toute simplicité', 'بكل سهولة وراحة')}</small></span></div>
          <div><PackageCheck size={22} strokeWidth={1.4}/><span><strong>{t('Retours sous 14 jours', 'إرجاع خلال ١٤ يوماً')}</strong><small>{t('Le temps de changer d’avis', 'لديك الوقت لتغيير رأيك')}</small></span></div>
          <div><Leaf size={21} strokeWidth={1.4}/><span><strong>{t('La qualité, naturellement', 'الجودة بكل طبيعية')}</strong><small>{t('Des pièces faites pour durer', 'قطع مصممة لتدوم')}</small></span></div>
        </section>
        <section id="collection" className="collection container">
          <div className="collection-heading"><div><p className="eyebrow"><span className="small-line"/>{t('MOINS, MAIS MIEUX', 'أقل، لكن أفضل')}</p><h2>{t('Vos nouveaux essentiels.', 'أساسياتك الجديدة.')}</h2><p className="collection-subtitle">{t('À porter aujourd’hui. À aimer longtemps.', 'ترتديها اليوم. وتحبها طويلاً.')}</p></div><StoreLink href="/boutique" className="collection-view-link">{t('Toute la collection', 'كل المجموعة')}<ArrowUpRight size={17}/></StoreLink></div>
          <div className="collection-toolbar"><div className="category-tabs">{categories.map(c => <button key={c.id} onClick={() => shop('all', false, c.id)} className={c.id === 'all' ? 'active' : ''}>{t(c.fr, c.ar)}{c.id === 'all' && <span>{products.length}</span>}</button>)}</div><div className="collection-tools"><StoreLink href="/boutique" className="filter-toggle"><Search size={15}/>{t('Trouver ma pièce', 'ابحث عن قطعتي')}</StoreLink><span className="tool-divider"/><StoreLink href="/boutique?filtres=1" className="filter-toggle"><SlidersHorizontal size={15}/>{t('Filtres', 'تصفية')}</StoreLink></div></div>
          <div className="product-grid">{products.slice(0, 4).map(product => <ProductCard key={product.id} product={product} onOpen={openProduct}/>)}</div>
          <div className="see-more"><StoreLink className="button outline" href="/boutique">{t('Encore plus d’essentiels', 'المزيد من الأساسيات')}<ArrowRight size={16}/></StoreLink><span>{t('Des pièces simples. Des possibilités infinies.', 'قطع بسيطة. احتمالات بلا حدود.')}</span></div>
        </section>
        <LandingEditorial content={landing.editorial} lang={lang}/>
        <section className="community container"><span className="community-mark">é.</span><div><p className="eyebrow">{t('LE STYLE PASSE. L’ESSENTIEL RESTE.', 'الموضة تتغير. الأساسيات تبقى.')}</p><h2>{t('Faites simple. Faites vous.', 'كن بسيطاً. كن أنت.')}</h2></div><StoreLink className="button outline" href="/boutique?tri=new">{t('Explorer les nouveautés', 'اكتشف الجديد')}<ArrowUpRight size={17}/></StoreLink></section>
      </>}
    </main>}

    <footer className="site-footer">
      <div className="footer-main container">
        <div className="footer-brand"><StoreLink className="wordmark" href="/">épure<span>.</span></StoreLink><p>{t('L’essentiel, simplement.\nDes pièces qui font du bien au quotidien.', 'الأساسيات بكل بساطة.\nقطع تضيف الراحة إلى كل يوم.')}</p><span className="footer-location">{t('Pensé avec soin, en Algérie.', 'صُمم بعناية في الجزائر.')}<span>✳</span></span></div>
        <div className="footer-column"><h3>{t('Le vestiaire', 'المجموعة')}</h3><StoreLink href="/boutique">{t('Toute la collection', 'كل المجموعة')}</StoreLink><StoreLink href="/boutique?collection=femme">{t('Femme', 'نساء')}</StoreLink><StoreLink href="/boutique?collection=homme">{t('Homme', 'رجال')}</StoreLink><StoreLink href="/boutique?tri=new">{t('Les nouveautés', 'الجديد')}</StoreLink></div>
        <div className="footer-column"><h3>{t('On est là pour vous', 'نحن هنا من أجلك')}</h3><button onClick={() => setOverlay('tracking')}>{t('Suivre ma commande', 'تتبع طلبي')}</button><button onClick={() => setOverlay('delivery')}>{t('Livraison & paiement', 'التوصيل والدفع')}</button><button onClick={() => setOverlay('returns')}>{t('Retours & échanges', 'الإرجاع والاستبدال')}</button><a href={`mailto:${market.contact_email}`}>{market.contact_email}<ArrowUpRight size={12}/></a></div>
        <div className="footer-note"><Leaf size={25} strokeWidth={1.2}/><h3>{t('Bien choisir, c’est déjà beaucoup.', 'الاختيار الجيد هو البداية.')}</h3><p>{t('Des coupes justes. Des matières agréables.\nDes essentiels qui restent.', 'قصات متقنة. خامات مريحة.\nوأساسيات تبقى.')}</p><span><ShieldCheck size={14}/>{t('Achetez l’esprit tranquille.', 'تسوق براحة بال.')}</span></div>
      </div>
      <div className="footer-bottom container"><span>© {new Date().getFullYear()} Épure. {t('Tous droits réservés.', 'جميع الحقوق محفوظة.')}</span><div><StoreLink href="/admin">{t('Espace gestion', 'لوحة الإدارة')}</StoreLink><span className="footer-bottom-divider"/><button onClick={() => setLang(lang === 'fr' ? 'ar' : 'fr')}><Globe2 size={13}/>{t('Français / العربية', 'العربية / Français')}</button><span className="footer-payment"><Banknote size={17}/>{t('Paiement à la livraison', 'الدفع عند الاستلام')}</span></div></div>
    </footer>

    {overlay === 'cart' && <Modal drawer title={`${t('Votre panier', 'سلتك')} (${count})`} onClose={closeAll}><Cart onCheckout={() => setOverlay('checkout')} onContinue={() => shop()}/></Modal>}
    {overlay === 'checkout' && <Modal wide title={t('La dernière étape.', 'الخطوة الأخيرة.')} onClose={closeAll}><Checkout onBack={() => setOverlay('cart')} onSuccess={newOrder => { setOrder(newOrder); setOverlay('confirmation') }}/></Modal>}
    {overlay === 'confirmation' && order && <Modal title={t('Votre commande est confirmée', 'تم تأكيد طلبك')} onClose={closeAll}><Confirmation order={order} onContinue={closeAll}/></Modal>}
    {overlay === 'tracking' && <Modal title={t('Suivre votre commande', 'تتبع طلبك')} onClose={closeAll}><Tracking/></Modal>}
    {overlay === 'favorites' && <Modal wide title={`${t('Vos coups de cœur', 'المفضلة')} (${favorites.length})`} onClose={closeAll}><div className="favorites-content">
      {products.filter(p => favorites.includes(p.id)).length ? <div className="product-grid">{products.filter(p => favorites.includes(p.id)).map(p => <ProductCard key={p.id} product={p} onOpen={openProduct}/>)}</div> : <div className="empty-state"><Heart size={40} strokeWidth={1}/><h3>{t('Gardez vos belles découvertes.', 'احتفظ باكتشافاتك الجميلة.')}</h3><p>{t('Touchez le cœur d’une pièce pour la retrouver ici.', 'اضغط على القلب بجانب أي قطعة لتجدها هنا.')}</p><NativeButton onPress={() => shop()}>{t('Découvrir la collection', 'اكتشف المجموعة')}</NativeButton></div>}
    </div></Modal>}
    {overlay === 'search' && <Modal title={t('À la recherche de l’essentiel ?', 'تبحث عن قطعتك الأساسية؟')} onClose={closeAll}>
      <div className="search-content">
        <form onSubmit={event => { event.preventDefault(); search() }}><div className="search-input-wrap"><Search size={21}/><input autoFocus aria-label={t('Rechercher un produit', 'البحث عن منتج')} placeholder={t('Une chemise, un t-shirt, une envie…', 'قميص، تيشيرت، قطعة تحبها…')} value={query} onChange={event => setQuery(event.target.value)}/><button type="submit" aria-label={t('Lancer la recherche', 'ابحث')}><ArrowRight size={21}/></button></div></form>
        <p className="eyebrow">{t('À DÉCOUVRIR', 'اكتشف')}</p><div className="search-suggestions">{categories.slice(1).map(c => <button key={c.id} onClick={() => shop('all', false, c.id)}>{t(c.fr, c.ar)}<ArrowUpRight size={14}/></button>)}</div>
        {query && <div className="search-preview">{searchResults.map(p => <StoreLink key={p.id} href={productPath(p)} onClick={closeAll}><img src={p.image} alt=""/><span>{p[`name_${lang}`]}</span><strong>{money(p.price)}</strong><ArrowUpRight size={16}/></StoreLink>)}{!searchResults.length && <p className="search-no-results">{t('Aucune pièce trouvée. Essayez un autre mot-clé.', 'لا توجد نتائج. جرّب كلمات أخرى.')}</p>}<button className="search-all" onClick={search}>{t('Rechercher dans toute la boutique', 'البحث في كل المتجر')}<ArrowRight size={15}/></button></div>}
      </div>
    </Modal>}
    {(overlay === 'delivery' || overlay === 'returns') && <Modal title={overlay === 'delivery' ? t('Livraison & paiement', 'التوصيل والدفع') : t('Retours & échanges', 'الإرجاع والاستبدال')} onClose={closeAll}>
      <div className="info-content">{overlay === 'delivery' ? <>
        <Truck size={32}/><h3>{t('Jusqu’à votre porte, en Algérie.', 'إلى بابك في الجزائر.')}</h3>
        <p>{t('Nous livrons partout en Algérie en 2 à 4 jours ouvrés après confirmation. La boutique fixe les frais de livraison de votre commande. Consultez le suivi pour voir les frais et le montant final.', 'نوصل إلى جميع أنحاء الجزائر خلال ٢ إلى ٤ أيام عمل بعد التأكيد. يحدد المتجر رسوم توصيل طلبك. يمكنك الاطلاع على الرسوم والمبلغ النهائي في تتبع الطلب.')}</p>
        <h4>{t('Payez quand votre colis arrive.', 'ادفع عند وصول طلبك.')}</h4><p>{t('Le paiement se fait en dinars algériens, en espèces directement auprès du livreur. Aucun compte n’est nécessaire.', 'ادفع نقداً بالدينار الجزائري لمندوب التوصيل. لا حاجة لإنشاء حساب.')}</p><button className="button primary" onClick={() => setOverlay('tracking')}>{t('Suivre ma commande', 'تتبع طلبي')}<ArrowRight size={16}/></button>
      </> : <>
        <PackageCheck size={32}/><h3>{t('Le droit de changer d’avis.', 'لك الحق في تغيير رأيك.')}</h3><p>{t('Vous disposez de 14 jours après réception pour demander un retour ou un échange. Les pièces doivent être non portées, non lavées et dans leur emballage d’origine avec leurs étiquettes.', 'يمكنك طلب الإرجاع أو الاستبدال خلال ١٤ يوماً من الاستلام. يجب أن تكون القطع غير مستعملة وغير مغسولة مع عبوتها وملصقاتها الأصلية.')}</p><p>{t('Écrivez-nous avec votre référence de commande et les pièces concernées. Notre équipe vous indiquera la marche à suivre et les frais éventuels avant tout retour.', 'راسلنا برقم طلبك والقطع المعنية. سيشرح فريقنا خطوات الإرجاع وأي تكاليف قبل البدء.')}</p><a className="button primary" href={`mailto:${market.contact_email}`}>{market.contact_email}<ArrowUpRight size={16}/></a>
      </>}</div>
    </Modal>}
    {toast && <div className="toast" role="status"><span><Check size={15}/></span>{toast}<button onClick={() => setToast('')} aria-label={t('Fermer', 'إغلاق')}><X size={15}/></button></div>}
  </>
}
