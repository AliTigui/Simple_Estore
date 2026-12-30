import { lazy, Suspense, useEffect, useState } from 'react'
import { ArrowRight, ArrowUpRight, Banknote, Check, ChevronDown, Globe2, Heart, Leaf, Menu, PackageCheck, Search, ShieldCheck, ShoppingBag, SlidersHorizontal, Truck, X } from 'lucide-react'
import { useStore } from './store'
import type { Order, Product } from './types'
import { navigateTo, normalizeSearch, productPath, StoreLink, useLocation } from './navigation'
import { NativeButton } from './components/NativeButton'
import { Modal } from './components/Modal'
import { ProductCard } from './components/ProductCard'
import { ProductPage } from './components/ProductPage'
import { Shop } from './components/Shop'
import { Cart } from './components/Cart'
import { Checkout, Confirmation, Tracking } from './components/Checkout'
import { LandingHero } from './components/LandingSections'
import { BrandLogo } from './components/BrandLogo'
import { brand } from '../shared/brand'
import { CatalogStatus } from './components/CatalogStatus'

const Admin = lazy(() => import('./components/Admin').then(module => ({ default: module.Admin })))
type Overlay = 'cart' | 'checkout' | 'tracking' | 'search' | 'favorites' | 'confirmation' | 'delivery' | 'returns' | 'privacy' | null

export default function App() {
  const { lang, setLang, t, money, products, categories, count, favorites, toast, setToast, landing, profile } = useStore()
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
    if (page === 'home') document.title = `${brand.name} — ${brand.tagline}`
    if (page === 'admin') document.title = `${t('Gestion', 'الإدارة')} — ${brand.name}`
    if (page === 'missing') document.title = `${t('Page introuvable', 'الصفحة غير موجودة')} — ${brand.name}`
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
        <StoreLink className="wordmark" href="/" aria-label={`${brand.name} — ${t('accueil', 'الرئيسية')}`}><BrandLogo/></StoreLink>
        <nav className="desktop-nav" aria-label={t('Navigation principale', 'القائمة الرئيسية')}>
          <StoreLink className={page === 'shop' && gender === 'all' ? 'active' : ''} href="/boutique">{t('La boutique', 'المتجر')}</StoreLink>
          <StoreLink href="/boutique?tri=new">{t('Nouveautés', 'الجديد')}</StoreLink>
          <button onClick={() => setOverlay('tracking')}>{t('Suivi de commande', 'تتبع الطلب')}</button>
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
        <StoreLink href="/boutique?tri=new">{t('Nouveautés', 'الجديد')}<ArrowUpRight size={18}/></StoreLink>
        <button onClick={() => { setOverlay('favorites'); setMobileMenu(false) }}>{t('Mes favoris', 'المفضلة')}<Heart size={18}/></button>
        <button onClick={() => { setOverlay('tracking'); setMobileMenu(false) }}>{t('Suivre ma commande', 'تتبع طلبي')}<PackageCheck size={18}/></button>
      </nav>}
    </header>

    {page === 'admin' ? <div id="main" tabIndex={-1}><Suspense fallback={<p className="catalog-status" role="status">{t('Chargement de la gestion…', 'جارٍ تحميل الإدارة…')}</p>}><Admin onBack={() => navigateTo('/')}/></Suspense></div> : <main id="main">
      {page === 'shop' ? <Shop onOpen={openProduct}/> : page === 'product' ? <ProductPage id={Number(productMatch![1])} onOpen={openProduct} onAdded={() => setOverlay('cart')}/> : page === 'missing' ? <div className="container empty-state"><Search size={38}/><h1>{t('Cette page s’est éclipsée.', 'هذه الصفحة غير موجودة.')}</h1><StoreLink href="/boutique" className="button primary">{t('Explorer la boutique', 'اكتشف المتجر')}</StoreLink></div> : <>
        <LandingHero content={landing.hero} lang={lang}/>
        <section className="benefits container" aria-label={t('Nos engagements', 'التزاماتنا')}>
          <div><Truck size={21} strokeWidth={1.4}/><span><strong>{t('Livraison en Algérie', 'توصيل في الجزائر')}</strong><small>{t('Frais confirmés par la boutique', 'يحدد المتجر رسوم التوصيل')}</small></span></div>
          <div><Banknote size={22} strokeWidth={1.4}/><span><strong>{t('Paiement à la livraison', 'الدفع عند الاستلام')}</strong><small>{t('En toute simplicité', 'بكل سهولة وراحة')}</small></span></div>
          <div><PackageCheck size={22} strokeWidth={1.4}/><span><strong>{t('Suivi de commande', 'تتبع الطلب')}</strong><small>{t('Avec votre référence et téléphone', 'باستخدام رقم الطلب والهاتف')}</small></span></div>
          <div><Banknote size={21} strokeWidth={1.4}/><span><strong>{t('Prix en dinars algériens', 'الأسعار بالدينار الجزائري')}</strong><small>{t('Sous-total affiché hors livraison', 'المجموع المعروض بدون التوصيل')}</small></span></div>
        </section>
        <section id="collection" className="collection container">
          <div className="collection-heading"><div><p className="eyebrow"><span className="small-line"/>MT_LUXE</p><h2>{t('La collection', 'المجموعة')}</h2><p className="collection-subtitle">{t('Découvrez les produits disponibles en boutique.', 'اكتشف المنتجات المتوفرة في المتجر.')}</p></div><StoreLink href="/boutique" className="collection-view-link">{t('Toute la collection', 'كل المجموعة')}<ArrowUpRight size={17}/></StoreLink></div>
          <div className="collection-toolbar"><div className="category-tabs">{categories.map(c => <button key={c.id} onClick={() => shop('all', false, c.id)} className={c.id === 'all' ? 'active' : ''}>{t(c.fr, c.ar)}{c.id === 'all' && <span>{products.length}</span>}</button>)}</div><div className="collection-tools"><StoreLink href="/boutique" className="filter-toggle"><Search size={15}/>{t('Trouver ma pièce', 'ابحث عن قطعتي')}</StoreLink><span className="tool-divider"/><StoreLink href="/boutique?filtres=1" className="filter-toggle"><SlidersHorizontal size={15}/>{t('Filtres', 'تصفية')}</StoreLink></div></div>
          <CatalogStatus/>
          <div className="product-grid">{products.slice(0, 4).map(product => <ProductCard key={product.id} product={product} onOpen={openProduct}/>)}</div>
          {products.length > 4 && <div className="see-more"><StoreLink className="button outline" href="/boutique">{t('Voir tous les produits', 'عرض جميع المنتجات')}<ArrowRight size={16}/></StoreLink></div>}
        </section>
      </>}
    </main>}

    <footer className="site-footer">
      <div className="footer-main container">
        <div className="footer-brand"><StoreLink className="wordmark" href="/" aria-label={`${brand.name} — ${t('accueil', 'الرئيسية')}`}><BrandLogo full/></StoreLink><p>{t('Sacs & accessoires.\nUne touche d’élégance, chaque jour.', 'حقائب وإكسسوارات.\nلمسة أناقة في كل يوم.')}</p><span className="footer-location">{t('Livraison en Algérie.', 'توصيل في الجزائر.')}</span></div>
        <div className="footer-column"><h3>{t('La boutique', 'المتجر')}</h3><StoreLink href="/boutique">{t('Toute la collection', 'كل المجموعة')}</StoreLink><StoreLink href="/boutique?tri=new">{t('Les nouveautés', 'الجديد')}</StoreLink>{categories.slice(1, 4).map(category => <StoreLink key={category.id} href={`/boutique?categorie=${category.id}`}>{category[lang]}</StoreLink>)}</div>
        <div className="footer-column"><h3>{t('Service client', 'خدمة العملاء')}</h3><button onClick={() => setOverlay('tracking')}>{t('Suivre ma commande', 'تتبع طلبي')}</button><button onClick={() => setOverlay('delivery')}>{t('Livraison & paiement', 'التوصيل والدفع')}</button>{profile.returns[lang] && <button onClick={() => setOverlay('returns')}>{t('Retours & échanges', 'الإرجاع والاستبدال')}</button>}<button onClick={() => setOverlay('privacy')}>{t('Confidentialité', 'الخصوصية')}</button>{profile.email && <a href={`mailto:${profile.email}`}>{profile.email}<ArrowUpRight size={12}/></a>}{profile.phone && <a href={`tel:${profile.phone}`} dir="ltr">{profile.phone}</a>}</div>
        <div className="footer-note"><Banknote size={25} strokeWidth={1.2}/><h3>{t('Paiement à la livraison', 'الدفع عند الاستلام')}</h3><p>{t('Payez en espèces à la réception. Les frais de livraison et le montant final sont consultables dans le suivi après confirmation.', 'ادفع نقداً عند الاستلام. تظهر رسوم التوصيل والمبلغ النهائي في تتبع الطلب بعد التأكيد.')}</p>{profile.legal_name && <p>{profile.legal_name}<br/>{profile.address}</p>}</div>
      </div>
      <div className="footer-bottom container"><span>© {new Date().getFullYear()} {brand.name}. {t('Tous droits réservés.', 'جميع الحقوق محفوظة.')}</span><div><StoreLink href="/admin">{t('Espace gestion', 'لوحة الإدارة')}</StoreLink><span className="footer-bottom-divider"/><button onClick={() => setLang(lang === 'fr' ? 'ar' : 'fr')}><Globe2 size={13}/>{t('Français / العربية', 'العربية / Français')}</button><span className="footer-payment"><Banknote size={17}/>{t('Paiement à la livraison', 'الدفع عند الاستلام')}</span></div></div>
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
        <form onSubmit={event => { event.preventDefault(); search() }}><div className="search-input-wrap"><Search size={21}/><input autoFocus aria-label={t('Rechercher un produit', 'البحث عن منتج')} placeholder={t('Nom du produit ou matière…', 'اسم المنتج أو الخامة…')} value={query} onChange={event => setQuery(event.target.value)}/><button type="submit" aria-label={t('Lancer la recherche', 'ابحث')}><ArrowRight size={21}/></button></div></form>
        <p className="eyebrow">{t('À DÉCOUVRIR', 'اكتشف')}</p><div className="search-suggestions">{categories.slice(1).map(c => <button key={c.id} onClick={() => shop('all', false, c.id)}>{t(c.fr, c.ar)}<ArrowUpRight size={14}/></button>)}</div>
        {query && <div className="search-preview">{searchResults.map(p => <StoreLink key={p.id} href={productPath(p)} onClick={closeAll}><img src={p.image} alt=""/><span>{p[`name_${lang}`]}</span><strong>{money(p.price)}</strong><ArrowUpRight size={16}/></StoreLink>)}{!searchResults.length && <p className="search-no-results">{t('Aucune pièce trouvée. Essayez un autre mot-clé.', 'لا توجد نتائج. جرّب كلمات أخرى.')}</p>}<button className="search-all" onClick={search}>{t('Rechercher dans toute la boutique', 'البحث في كل المتجر')}<ArrowRight size={15}/></button></div>}
      </div>
    </Modal>}
    {(overlay === 'delivery' || overlay === 'returns') && <Modal title={overlay === 'delivery' ? t('Livraison & paiement', 'التوصيل والدفع') : t('Retours & échanges', 'الإرجاع والاستبدال')} onClose={closeAll}>
      <div className="info-content">{overlay === 'delivery' ? <>
        <Truck size={32}/><h3>{t('Jusqu’à votre porte, en Algérie.', 'إلى بابك في الجزائر.')}</h3>
        <p>{profile.delivery[lang] || t('La boutique vous confirme la disponibilité de la livraison et le délai pour votre adresse. Consultez le suivi pour voir les frais et le montant final après confirmation.', 'يؤكد المتجر توفر التوصيل وموعده لعنوانك. راجع تتبع الطلب لمعرفة الرسوم والمبلغ النهائي بعد التأكيد.')}</p>
        <h4>{t('Payez quand votre colis arrive.', 'ادفع عند وصول طلبك.')}</h4><p>{t('Le paiement se fait en dinars algériens, en espèces directement auprès du livreur. Aucun compte n’est nécessaire.', 'ادفع نقداً بالدينار الجزائري لمندوب التوصيل. لا حاجة لإنشاء حساب.')}</p><button className="button primary" onClick={() => setOverlay('tracking')}>{t('Suivre ma commande', 'تتبع طلبي')}<ArrowRight size={16}/></button>
      </> : <>
        <PackageCheck size={32}/><h3>{t('Retours & échanges', 'الإرجاع والاستبدال')}</h3><p className="policy-text">{profile.returns[lang]}</p>{profile.email && <a className="button primary" href={`mailto:${profile.email}`}>{profile.email}<ArrowUpRight size={16}/></a>}{profile.phone && <a className="button outline" href={`tel:${profile.phone}`} dir="ltr">{profile.phone}</a>}
      </>}</div>
    </Modal>}
    {overlay === 'privacy' && <Modal title={t('Confidentialité', 'الخصوصية')} onClose={closeAll}><div className="info-content"><h3>{t('Vos données de commande', 'بيانات طلبك')}</h3><p>{t('Votre nom, téléphone et adresse sont utilisés pour traiter la commande, organiser la livraison et gérer son suivi. Ils sont accessibles aux personnes chargées de ces opérations.', 'يُستخدم اسمك ورقم هاتفك وعنوانك لمعالجة الطلب وتنظيم التوصيل وتتبعه. يمكن للأشخاص المسؤولين عن هذه العمليات الوصول إليها.')}</p><p>{t('Le panier, les favoris et la langue sont mémorisés dans votre navigateur. Les cookies de session servent à la connexion de l’administration. Aucun outil publicitaire ni analytique tiers n’est intégré.', 'تُحفظ السلة والمفضلة واللغة في متصفحك. تُستخدم ملفات جلسة الارتباط لتسجيل دخول الإدارة. لا توجد أدوات إعلانية أو تحليلية تابعة لجهات خارجية.')}</p><p>{t('Les photos et polices externes sont chargées depuis leurs hébergeurs, qui reçoivent les informations techniques de connexion. Pour toute question sur vos données, contactez la boutique avec votre référence de commande.', 'تُحمّل الصور والخطوط الخارجية من مستضيفيها الذين يتلقون معلومات الاتصال التقنية. لأي سؤال حول بياناتك، تواصل مع المتجر مع ذكر رقم الطلب.')}</p>{profile.email && <a href={`mailto:${profile.email}`} className="text-link">{profile.email}</a>}{profile.phone && <a href={`tel:${profile.phone}`} className="text-link" dir="ltr">{profile.phone}</a>}</div></Modal>}
    {toast && <div className="toast" role="status"><span><Check size={15}/></span>{toast}<button onClick={() => setToast('')} aria-label={t('Fermer', 'إغلاق')}><X size={15}/></button></div>}
  </>
}
