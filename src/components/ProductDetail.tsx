import { useState } from 'react'
import { Check, ChevronDown, Copy, Heart, Minus, Plus, Share2, ShoppingBag, Truck } from 'lucide-react'
import { useStore } from '../store'
import type { Product } from '../types'
import { NativeButton } from './NativeButton'
import { productPath } from '../navigation'
import { availableColorStock, availableSizeStock, remainingColorStock, remainingSizeStock } from '../../shared/inventory'
import { StoreImage } from './StoreImage'

export function ProductDetail({ product, onAdded }: { product: Product; onAdded: () => void }) {
  const { lang, t, money, addToCart, favorites, toggleFavorite, setToast, profile, cart } = useStore()
  const [color, setColor] = useState(product.colors.find(c => availableColorStock(product, c.hex) > 0) || product.colors[0])
  const [size, setSize] = useState(product.sizes.length === 1 && availableSizeStock(product, color.hex, product.sizes[0]) ? product.sizes[0] : '')
  const colorStock = availableColorStock(product, color.hex)
  const remaining = size ? remainingSizeStock(product, color.hex, size, cart) : remainingColorStock(product, color.hex, cart)
  const [quantity, setQuantity] = useState(1)
  const [error, setError] = useState('')
  const [manualLink, setManualLink] = useState('')
  const copyLink = async () => {
    const url = window.location.origin + productPath(product)
    try {
      await navigator.clipboard.writeText(url)
      setToast(t('Lien du produit copié. À vous de le partager !', 'تم نسخ رابط المنتج. شاركه الآن!'))
    } catch { setManualLink(url) }
  }
  const share = async () => {
    if (!navigator.share) { await copyLink(); return }
    try {
      await navigator.share({ title: `${product[`name_${lang}`]} — MT_LUXE`, text: product[`name_${lang}`], url: window.location.origin + productPath(product) })
    } catch (err) { if (!(err instanceof Error && err.name === 'AbortError')) await copyLink() }
  }
  return <div className="product-detail">
    <div className="detail-photo"><StoreImage src={product.image} alt={product[`name_${lang}`]}/><span className="detail-photo-label">MT_LUXE — ACCESSORIES & BAGS</span></div>
    <div className="detail-content">
      <p className="eyebrow">{t('LA SÉLECTION MT_LUXE', 'مختارات MT_LUXE')}</p>
      <h1>{product[`name_${lang}`]}</h1>
      <div className="detail-price">{money(product.price)} {product.old_price && <del>{money(product.old_price)}</del>}</div>
      <div className="product-share"><button onClick={share}><Share2 size={14}/>{t('Partager cette pièce', 'شارك هذه القطعة')}</button><button onClick={copyLink}><Copy size={13}/>{t('Copier le lien', 'نسخ الرابط')}</button></div>
      {manualLink && <label className="manual-share-link">{t('Votre lien à partager', 'رابط المشاركة')}<input readOnly value={manualLink} dir="ltr" onFocus={event => event.currentTarget.select()}/></label>}
      <p className="detail-description">{product[`description_${lang}`]}</p>
      <div className="choice-label">{t('Couleur', 'اللون')} <span>— {color[`name_${lang}`]}</span></div>
      <div className="color-options">{product.colors.map(c => <button key={c.hex} disabled={!availableColorStock(product, c.hex)} title={`${c[`name_${lang}`]}${!availableColorStock(product, c.hex) ? t(' — Épuisé', ' — نفدت الكمية') : ''}`} aria-label={c[`name_${lang}`]} aria-pressed={color.hex === c.hex} className={color.hex === c.hex ? 'selected' : ''} onClick={() => { setColor(c); if (!availableSizeStock(product, c.hex, size)) setSize(''); setQuantity(1); setError('') }}><span style={{ background: c.hex }}>{color.hex === c.hex && <Check size={15} color={['#30302e', '#515253', '#52677f'].includes(c.hex) ? 'white' : '#321038'}/>}</span></button>)}</div>
      <div className="choice-label size-label">{product.size_type === 'dimensions' ? t('Dimensions', 'الأبعاد') : t('Taille', 'المقاس')}{product.sizes.includes('TU') && <span>{t('TU : taille unique', 'TU: مقاس موحّد')}</span>}</div>
      <div className={`size-options stock-size-options ${product.size_type === 'dimensions' ? 'dimension-options' : ''}`}>{product.sizes.map(s => {
        const soldOut = !availableSizeStock(product, color.hex, s)
        return <button className={s === size && !soldOut ? 'selected' : ''} disabled={soldOut} aria-label={s} title={soldOut ? t('Épuisé pour cette couleur', 'نفدت الكمية لهذا اللون') : s} aria-pressed={s === size && !soldOut} key={s} onClick={() => { setSize(s); setQuantity(1); setError('') }}><bdi>{s}</bdi>{soldOut && <small>{t('Épuisé', 'نفدت الكمية')}</small>}</button>
      })}</div>
      {product.stock_by_size && size && <p className="size-stock-note" role="status">{availableSizeStock(product, color.hex, size)} {t('disponible(s) pour cette taille et cette couleur', 'متوفر لهذا المقاس واللون')}</p>}
      <p className={`stock-note ${!colorStock ? 'sold-out' : ''}`}><span/>{colorStock ? t('Couleur disponible', 'اللون متوفر') : t('Cette couleur est épuisée', 'نفدت كمية هذا اللون')}</p>
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="detail-buy-row"><div className="quantity-control"><button aria-label={t('Diminuer', 'تقليل')} disabled={quantity <= 1} onClick={() => setQuantity(quantity - 1)}><Minus size={14}/></button><span>{quantity}</span><button aria-label={t('Augmenter', 'زيادة')} disabled={quantity >= Math.min(20, remaining)} onClick={() => setQuantity(quantity + 1)}><Plus size={14}/></button></div><button className={`icon-button detail-favorite ${favorites.includes(product.id) ? 'is-favorite' : ''}`} onClick={() => toggleFavorite(product.id)} aria-label={t('Favoris', 'المفضلة')} aria-pressed={favorites.includes(product.id)}><Heart size={20} fill={favorites.includes(product.id) ? 'currentColor' : 'none'}/></button></div>
      <div className="sticky-buy"><NativeButton disabled={!remaining || quantity > remaining} onPress={() => { if (!size) { setError(t('Choisissez une taille ou des dimensions pour continuer.', 'اختر المقاس أو الأبعاد للمتابعة.')); return } if (addToCart(product, size, color, quantity)) onAdded() }} icon={<ShoppingBag size={17} color="white"/>}>{t('Ajouter au panier', 'إضافة إلى السلة')}</NativeButton></div>
      <div className="detail-promises"><span><Truck size={16}/>{t('Livraison en Algérie · Paiement à la réception', 'توصيل في الجزائر · الدفع عند الاستلام')}</span></div>
      {product[`material_${lang}`] && <details className="detail-accordion"><summary>{t('Matière', 'الخامة')}<ChevronDown size={16}/></summary><p>{product[`material_${lang}`]}</p></details>}
      <details className="detail-accordion"><summary>{t('Livraison & paiement', 'التوصيل والدفع')}<ChevronDown size={16}/></summary><p>{t('Prix hors livraison. Les frais et le montant final sont affichés dans le suivi après confirmation par la boutique. Paiement à la livraison en dinars algériens.', 'السعر بدون التوصيل. تظهر الرسوم والمبلغ النهائي في تتبع الطلب بعد تأكيد المتجر. الدفع عند الاستلام بالدينار الجزائري.')}</p>{profile.delivery[lang] && <p className="policy-text">{profile.delivery[lang]}</p>}</details>
      {profile.returns[lang] && <details className="detail-accordion"><summary>{t('Retours & échanges', 'الإرجاع والاستبدال')}<ChevronDown size={16}/></summary><p className="policy-text">{profile.returns[lang]}</p></details>}
    </div>
  </div>
}
