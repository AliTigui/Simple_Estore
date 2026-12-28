import { useEffect } from 'react'
import { ArrowLeft, Search } from 'lucide-react'
import { useStore } from '../store'
import { productPath, StoreLink } from '../navigation'
import { ProductDetail } from './ProductDetail'
import { ProductCard } from './ProductCard'
import type { Product } from '../types'

export function ProductPage({ id, onAdded, onOpen }: { id: number; onAdded: () => void; onOpen: (product: Product) => void }) {
  const { products, categories, loading, online, refreshProducts, t, lang } = useStore()
  const product = products.find(p => p.id === id)
  const category = categories.find(c => c.id === product?.category)
  const previous = window.history.state?.from
  const returnTo = typeof previous === 'string' && (previous === '/' || previous.startsWith('/boutique')) ? previous : '/boutique'
  useEffect(() => {
    if (!product) return
    document.title = `${product[`name_${lang}`]} — Épure Algérie`
    const description = document.querySelector('meta[name="description"]')
    const oldDescription = description?.getAttribute('content') || ''
    description?.setAttribute('content', product[`description_${lang}`])
    const canonical = document.createElement('link')
    canonical.rel = 'canonical'
    canonical.href = window.location.origin + productPath(product)
    document.head.appendChild(canonical)
    return () => { canonical.remove(); description?.setAttribute('content', oldDescription) }
  }, [product, lang])
  if (!product) return <section className="container product-page"><div className="empty-state"><Search size={38} strokeWidth={1.2}/><h1>{loading ? t('Un instant, votre pièce arrive…', 'لحظة، نجهز قطعتك…') : online ? t('Cette pièce n’est plus au vestiaire.', 'هذه القطعة لم تعد متوفرة.') : t('Retrouvons votre pièce.', 'لنعثر على قطعتك.')}</h1><p>{!loading && (online ? t('Découvrez nos autres essentiels dans la boutique.', 'اكتشف أساسياتنا الأخرى في المتجر.') : t('Reconnectez-vous pour charger ce produit.', 'أعد الاتصال لتحميل هذا المنتج.'))}</p>{!loading && !online && <button className="button primary" onClick={() => void refreshProducts()}>{t('Réessayer', 'إعادة المحاولة')}</button>}<StoreLink href="/boutique" className="button outline">{t('Retour à la boutique', 'العودة إلى المتجر')}</StoreLink></div></section>
  const related = products.filter(p => p.id !== product.id).sort((a, b) => Number(b.category === product.category) - Number(a.category === product.category)).slice(0, 4)
  return <section className="product-page container">
    <nav className="breadcrumbs" aria-label={t('Fil d’Ariane', 'مسار التنقل')}><StoreLink href="/">{t('Accueil', 'الرئيسية')}</StoreLink><span>/</span><StoreLink href="/boutique">{t('La boutique', 'المتجر')}</StoreLink><span>/</span><StoreLink href={`/boutique?categorie=${product.category}`}>{category && t(category.fr, category.ar)}</StoreLink><span>/</span><span aria-current="page">{product[`name_${lang}`]}</span></nav>
    <StoreLink href={returnTo} className="product-back text-link"><ArrowLeft size={14}/>{t('Retour à la sélection', 'العودة إلى المختارات')}</StoreLink>
    <ProductDetail key={product.id} product={product} onAdded={onAdded}/>
    {related.length > 0 && <section className="related-products"><div className="collection-heading"><div><p className="eyebrow">{t('LES BELLES ASSOCIATIONS', 'قطع تتكامل معاً')}</p><h2>{t('Elles vont si bien ensemble.', 'معاً، أجمل.')}</h2></div><StoreLink href="/boutique" className="collection-view-link">{t('Toute la collection', 'كل المجموعة')}</StoreLink></div><div className="product-grid">{related.map(p => <ProductCard key={p.id} product={p} onOpen={onOpen}/>)}</div></section>}
  </section>
}
