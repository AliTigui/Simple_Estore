import { ArrowUpRight, Heart, Plus } from 'lucide-react'
import { useStore } from '../store'
import type { Product } from '../types'
import { availableStock } from '../../shared/inventory'
import { isPlainClick, productPath } from '../navigation'
import { StoreImage } from './StoreImage'

export function ProductCard({ product, onOpen }: { product: Product; onOpen: (product: Product) => void }) {
  const { lang, t, money, favorites, toggleFavorite } = useStore()
  return <article className="product-card">
    <div className="product-image-wrap">
      <a className="product-image-button" href={productPath(product)} onClick={event => { if (isPlainClick(event)) { event.preventDefault(); onOpen(product) } }} aria-label={product[`name_${lang}`]}>
        <StoreImage src={product.image} alt={product[`name_${lang}`]} loading="lazy" />
      </a>
      {product.badge && <span className={`product-badge ${product.badge === 'new' ? 'new' : ''}`}>{product.badge === 'new' ? t('NOUVEAU', 'جديد') : t('BEST-SELLER', 'الأكثر مبيعاً')}</span>}
      <button className={`favorite-button ${favorites.includes(product.id) ? 'is-favorite' : ''}`} aria-label={t('Ajouter aux favoris', 'إضافة إلى المفضلة')} aria-pressed={favorites.includes(product.id)} onClick={() => toggleFavorite(product.id)}><Heart size={17} fill={favorites.includes(product.id) ? 'currentColor' : 'none'} /></button>
      <button className="quick-add" onClick={() => onOpen(product)}><span>{t('Choisir ma taille', 'اختيار المقاس')}</span><Plus size={16}/></button>
      {!availableStock(product) && <span className="out-of-stock">{t('Épuisé', 'نفدت الكمية')}</span>}
    </div>
    <div className="product-card-details">
      <a className="product-title" href={productPath(product)} onClick={event => { if (isPlainClick(event)) { event.preventDefault(); onOpen(product) } }}>{product[`name_${lang}`]}<ArrowUpRight size={16}/></a>
      <p className="product-material">{product[`material_${lang}`]}</p>
      <div className="product-card-bottom"><div className="price">{money(product.price)} {product.old_price && <del>{money(product.old_price)}</del>}</div><div className="color-dots">{product.colors.map(color => <span key={color.hex} style={{ background: color.hex }} title={color[`name_${lang}`]}/>)}</div></div>
    </div>
  </article>
}
