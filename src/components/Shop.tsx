import { useEffect, useMemo, useState } from 'react'
import { ArrowUpRight, Check, ChevronDown, Grid2X2, LayoutGrid, Search, SlidersHorizontal, Truck, X } from 'lucide-react'
import { useStore } from '../store'
import { navigateTo, normalizeSearch, StoreLink, useLocation } from '../navigation'
import type { Product } from '../types'
import { ProductCard } from './ProductCard'
import { NativeButton } from './NativeButton'

export function Shop({ onOpen }: { onOpen: (product: Product) => void }) {
  const { products, categories, lang, t, money } = useStore()
  const location = useLocation()
  const params = new URLSearchParams(location.split('?')[1])
  const query = params.get('q') || ''
  const category = categories.some(c => c.id === params.get('categorie')) ? params.get('categorie')! : 'all'
  const gender = ['femme', 'homme'].includes(params.get('collection') || '') ? params.get('collection')! : 'all'
  const size = params.get('taille') || ''
  const color = params.get('couleur') || ''
  const rawPrice = params.get('prix')
  const price = rawPrice !== null && rawPrice.trim() !== '' && Number.isFinite(Number(rawPrice)) && Number(rawPrice) >= 0 ? Number(rawPrice) : null
  const sort = params.get('tri') || 'featured'
  const compact = params.get('vue') === 'compact'
  const filterCount = Number(Boolean(size)) + Number(Boolean(color)) + Number(price !== null)
  const [filtersOpen, setFiltersOpen] = useState(filterCount > 0 || params.get('filtres') === '1')
  const priceCeiling = Math.max(1000, ...products.map(p => Math.ceil(Number(p.price) / 100) * 100))
  const colors = [...new Map(products.flatMap(p => p.colors).map(c => [c.hex, c])).values()]

  useEffect(() => {
    document.title = query ? `${query} — Boutique Épure Algérie` : t('La boutique — Épure Algérie', 'المتجر — إيبور الجزائر')
  }, [query, lang])

  const update = (key: string, value: string, replace = false) => {
    const next = new URLSearchParams(window.location.search)
    if (!value || value === 'all' || value === 'featured') next.delete(key)
    else next.set(key, value)
    navigateTo(`/boutique${next.size ? `?${next}` : ''}`, { replace, scroll: false })
  }
  const reset = () => navigateTo('/boutique', { scroll: false })
  const filtered = useMemo(() => {
    const words = normalizeSearch(query).split(/\s+/).filter(Boolean)
    const result = products.filter(p => {
      const label = categories.find(c => c.id === p.category)
      const searchable = normalizeSearch(`${p.name_fr} ${p.name_ar} ${p.material_fr} ${p.material_ar} ${p.description_fr} ${p.description_ar} ${label?.fr} ${label?.ar}`)
      return (category === 'all' || p.category === category)
        && (gender === 'all' || p.gender === gender || p.gender === 'unisex')
        && (!size || p.sizes.includes(size))
        && (!color || p.colors.some(c => c.hex === color))
        && (price === null || Number(p.price) <= price)
        && words.every(word => searchable.includes(word))
    })
    if (sort === 'low') result.sort((a, b) => Number(a.price) - Number(b.price))
    if (sort === 'high') result.sort((a, b) => Number(b.price) - Number(a.price))
    if (sort === 'new') result.sort((a, b) => Number(b.badge === 'new') - Number(a.badge === 'new') || b.id - a.id)
    return result
  }, [products, categories, query, category, gender, size, color, price, sort])

  const chips = [
    ...(query ? [{ key: 'q', label: `« ${query} »` }] : []),
    ...(gender !== 'all' ? [{ key: 'collection', label: gender === 'femme' ? t('Femme', 'نساء') : t('Homme', 'رجال') }] : []),
    ...(size ? [{ key: 'taille', label: `${t('Taille', 'المقاس')} ${size}` }] : []),
    ...(color ? [{ key: 'couleur', label: colors.find(c => c.hex === color)?.[`name_${lang}`] || color }] : []),
    ...(price !== null ? [{ key: 'prix', label: `${t('Jusqu’à', 'حتى')} ${money(price)}` }] : []),
  ]

  return <section className="shop-page container">
    <nav className="breadcrumbs" aria-label={t('Fil d’Ariane', 'مسار التنقل')}><StoreLink href="/">{t('Accueil', 'الرئيسية')}</StoreLink><span>/</span><span aria-current="page">{t('La boutique', 'المتجر')}</span></nav>
    <div className="shop-intro">
      <div><p className="eyebrow"><span className="small-line"/>{t('LE VESTIAIRE ÉPURE', 'مجموعة إيبور')}</p><h1>{t('Votre style. Vos essentiels.', 'أسلوبك. أساسياتك.')}</h1><p>{t('Trouvez les pièces qui vous ressemblent. Le reste, c’est vous.', 'اعثر على القطع التي تشبهك. وأضف إليها لمستك.')}</p></div>
      <div className="shop-delivery"><Truck size={22} strokeWidth={1.4}/><span>{t('Chez vous, en Algérie.', 'إلى بيتك، في الجزائر.')}<small>{t('Paiement à la livraison', 'الدفع عند الاستلام')}</small></span></div>
    </div>
    <div className="shop-search-row">
      <form role="search" className="shop-search" onSubmit={event => event.preventDefault()}>
        <Search size={20}/>
        <input type="search" aria-label={t('Rechercher dans la boutique', 'البحث في المتجر')} placeholder={t('Rechercher une pièce, une matière, une envie…', 'ابحث عن قطعة، خامة، أسلوب…')} value={query} onChange={event => update('q', event.target.value, true)}/>
        {query && <button type="button" className="icon-button" aria-label={t('Effacer la recherche', 'مسح البحث')} onClick={() => update('q', '', true)}><X size={16}/></button>}
        <span className="search-shortcut">{t('À VOUS DE TROUVER', 'اكتشف ما يناسبك')}</span>
      </form>
      <label className="shop-gender"><span>{t('Collection', 'المجموعة')}</span><select value={gender} onChange={event => update('collection', event.target.value)}><option value="all">{t('Pour tout le monde', 'للجميع')}</option><option value="femme">{t('Femme', 'نساء')}</option><option value="homme">{t('Homme', 'رجال')}</option></select><ChevronDown size={15}/></label>
    </div>
    <div className="collection-toolbar">
      <div className="category-tabs">{categories.map(c => <button key={c.id} className={category === c.id ? 'active' : ''} aria-pressed={category === c.id} onClick={() => update('categorie', c.id)}>{t(c.fr, c.ar)}</button>)}</div>
      <div className="collection-tools"><button className={`filter-toggle ${filtersOpen || filterCount ? 'active' : ''}`} aria-expanded={filtersOpen} aria-controls="shop-filters" onClick={() => setFiltersOpen(!filtersOpen)}><SlidersHorizontal size={15}/>{t('Filtres', 'تصفية')}{filterCount > 0 && <span>{filterCount}</span>}</button><span className="tool-divider"/><label className="sort-label"><span>{t('Trier par :', 'الترتيب:')}</span><select aria-label={t('Trier les produits', 'ترتيب المنتجات')} value={sort} onChange={event => update('tri', event.target.value)}><option value="featured">{t('Notre sélection', 'مختاراتنا')}</option><option value="new">{t('Nouveautés', 'الجديد')}</option><option value="low">{t('Prix croissant', 'السعر: من الأقل')}</option><option value="high">{t('Prix décroissant', 'السعر: من الأعلى')}</option></select><ChevronDown size={12}/></label></div>
    </div>
    {filtersOpen && <div className="filter-panel" id="shop-filters">
      <fieldset><legend>{t('Taille', 'المقاس')}</legend><div className="size-options">{['XS', 'S', 'M', 'L', 'XL', 'XXL'].map(value => <button key={value} aria-pressed={size === value} className={size === value ? 'selected' : ''} onClick={() => update('taille', size === value ? '' : value)}>{value}</button>)}</div></fieldset>
      <fieldset><legend>{t('Couleur', 'اللون')}</legend><div className="filter-colors">{colors.map(c => <button key={c.hex} title={c[`name_${lang}`]} aria-label={c[`name_${lang}`]} aria-pressed={color === c.hex} className={color === c.hex ? 'selected' : ''} style={{ background: c.hex }} onClick={() => update('couleur', color === c.hex ? '' : c.hex)}>{color === c.hex && <Check size={13}/>}</button>)}</div></fieldset>
      <fieldset className="price-filter"><legend>{t('Prix maximum', 'السعر الأقصى')}<strong>{money(price ?? priceCeiling)}</strong></legend><input type="range" aria-label={t('Prix maximum', 'السعر الأقصى')} min={0} max={Math.max(priceCeiling, price || 0)} step={10} value={price ?? priceCeiling} onChange={event => update('prix', Number(event.target.value) === priceCeiling ? '' : event.target.value, true)}/><div><span>{money(0)}</span><span>{money(priceCeiling)}</span></div></fieldset>
      <button className="text-link" onClick={reset}>{t('Tout effacer', 'مسح الكل')}<X size={13}/></button>
    </div>}
    {chips.length > 0 && <div className="active-filters">{chips.map(chip => <button key={chip.key} onClick={() => update(chip.key, '')}>{chip.label}<X size={12}/></button>)}<button className="clear-filters" onClick={reset}>{t('Tout effacer', 'مسح الكل')}</button></div>}
    <div className="shop-results-bar"><p role="status" aria-live="polite"><strong>{filtered.length}</strong> {t(filtered.length === 1 ? 'pièce à découvrir' : 'pièces à découvrir', 'قطعة لاكتشافها')}</p><div className="view-options" role="group" aria-label={t('Affichage des produits', 'عرض المنتجات')}><button aria-label={t('Grille détaillée', 'عرض مفصل')} aria-pressed={!compact} className={!compact ? 'active' : ''} onClick={() => update('vue', '')}><Grid2X2 size={16}/></button><button aria-label={t('Grille compacte', 'عرض مضغوط')} aria-pressed={compact} className={compact ? 'active' : ''} onClick={() => update('vue', 'compact')}><LayoutGrid size={16}/></button></div></div>
    {filtered.length ? <div className={`product-grid shop-product-grid ${compact ? 'compact-grid' : ''}`}>{filtered.map(product => <ProductCard key={product.id} product={product} onOpen={onOpen}/>)}</div> : <div className="empty-state shop-empty"><Search size={40} strokeWidth={1.2}/><h2>{t('On n’a pas encore trouvé votre pièce.', 'لم نعثر على قطعتك بعد.')}</h2><p>{t('Essayez un autre mot-clé ou élargissez vos filtres. Votre prochain essentiel n’est pas loin.', 'جرّب كلمات أخرى أو عدّل خيارات التصفية. قطعتك القادمة بانتظارك.')}</p><NativeButton onPress={reset}>{t('Voir toute la collection', 'عرض كل المجموعة')}</NativeButton></div>}
    <div className="shop-bottom-note"><span>ÉPURE ESSENTIALS</span><p>{t('Des pièces simples. Des possibilités infinies.', 'قطع بسيطة. احتمالات بلا حدود.')}</p><StoreLink href="/">{t('Découvrir l’esprit Épure', 'اكتشف روح إيبور')}<ArrowUpRight size={15}/></StoreLink></div>
  </section>
}
