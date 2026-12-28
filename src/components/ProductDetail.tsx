import { useState } from 'react'
import { Check, ChevronDown, Copy, Heart, Leaf, Minus, Plus, Ruler, Share2, ShoppingBag, Truck } from 'lucide-react'
import { useStore } from '../store'
import type { Product } from '../types'
import { NativeButton } from './NativeButton'
import { productPath } from '../navigation'
import { market } from '../../shared/market'
import { availableStock } from '../../shared/inventory'

export function ProductDetail({ product, onAdded }: { product: Product; onAdded: () => void }) {
  const { lang, t, money, addToCart, favorites, toggleFavorite, setToast } = useStore()
  const stock = availableStock(product)
  const [size, setSize] = useState('')
  const [color, setColor] = useState(product.colors[0])
  const [quantity, setQuantity] = useState(1)
  const [sizeGuide, setSizeGuide] = useState(false)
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
    <div className="detail-photo"><img src={product.image} alt={product[`name_${lang}`]}/><span className="detail-photo-label">MT_LUXE — ACCESSORIES & BAGS</span></div>
    <div className="detail-content">
      <p className="eyebrow">{t('LA SÉLECTION MT_LUXE', 'مختارات MT_LUXE')}</p>
      <h1>{product[`name_${lang}`]}</h1>
      <div className="detail-price">{money(product.price)} {product.old_price && <del>{money(product.old_price)}</del>}</div>
      <div className="product-share"><button onClick={share}><Share2 size={14}/>{t('Partager cette pièce', 'شارك هذه القطعة')}</button><button onClick={copyLink}><Copy size={13}/>{t('Copier le lien', 'نسخ الرابط')}</button></div>
      {manualLink && <label className="manual-share-link">{t('Votre lien à partager', 'رابط المشاركة')}<input readOnly value={manualLink} dir="ltr" onFocus={event => event.currentTarget.select()}/></label>}
      <p className="detail-description">{product[`description_${lang}`]}</p>
      <div className="choice-label">{t('Couleur', 'اللون')} <span>— {color[`name_${lang}`]}</span></div>
      <div className="color-options">{product.colors.map(c => <button key={c.hex} title={c[`name_${lang}`]} aria-label={c[`name_${lang}`]} aria-pressed={color.hex === c.hex} className={color.hex === c.hex ? 'selected' : ''} onClick={() => setColor(c)}><span style={{ background: c.hex }}>{color.hex === c.hex && <Check size={15} color={['#30302e', '#515253', '#52677f'].includes(c.hex) ? 'white' : '#321038'}/>}</span></button>)}</div>
      <div className="choice-label size-label">{t('Taille', 'المقاس')}<button className="text-link" onClick={() => setSizeGuide(!sizeGuide)}><Ruler size={14}/>{t('Guide des tailles', 'دليل المقاسات')}</button></div>
      {sizeGuide && <div className="size-guide"><p>{t('Mesures du corps en cm. Entre deux tailles ? Choisissez la plus grande.', 'قياسات الجسم بالسنتيمتر. إذا كنت بين مقاسين اختر الأكبر.')}</p><table><thead><tr><th>{t('Taille', 'المقاس')}</th><th>{t('Poitrine', 'الصدر')}</th><th>{t('Taille', 'الخصر')}</th></tr></thead><tbody>{[['XS','80–86','62–68'],['S','86–92','68–74'],['M','92–98','74–80'],['L','98–104','80–86'],['XL','104–112','86–94'],['XXL','112–120','94–102']].map(row => <tr key={row[0]}>{row.map((cell, i) => <td key={i}>{cell}</td>)}</tr>)}</tbody></table></div>}
      <div className="size-options">{product.sizes.map(s => <button className={s === size ? 'selected' : ''} aria-pressed={s === size} key={s} onClick={() => { setSize(s); setError('') }}>{s}</button>)}</div>
      <p className={`stock-note ${!stock ? 'sold-out' : ''}`}><span/>{stock ? t('En stock, prêt à vous rejoindre', 'متوفر وجاهز للشحن') : t('Cette pièce est épuisée', 'نفدت هذه القطعة')}</p>
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="detail-buy-row"><div className="quantity-control"><button aria-label={t('Diminuer', 'تقليل')} disabled={quantity <= 1} onClick={() => setQuantity(quantity - 1)}><Minus size={14}/></button><span>{quantity}</span><button aria-label={t('Augmenter', 'زيادة')} disabled={quantity >= Math.min(20, stock)} onClick={() => setQuantity(quantity + 1)}><Plus size={14}/></button></div><button className={`icon-button detail-favorite ${favorites.includes(product.id) ? 'is-favorite' : ''}`} onClick={() => toggleFavorite(product.id)} aria-label={t('Favoris', 'المفضلة')} aria-pressed={favorites.includes(product.id)}><Heart size={20} fill={favorites.includes(product.id) ? 'currentColor' : 'none'}/></button></div>
      <div className="sticky-buy"><NativeButton disabled={!stock} onPress={() => { if (!size) { setError(t('Choisissez votre taille pour continuer.', 'اختر المقاس للمتابعة.')); return } if (addToCart(product, size, color, quantity)) onAdded() }} icon={<ShoppingBag size={17} color="white"/>}>{t('Ajouter au panier', 'إضافة إلى السلة')}</NativeButton></div>
      <div className="detail-promises"><span><Truck size={16}/>{t('Livraison en 2 à 4 jours', 'التوصيل خلال ٢ إلى ٤ أيام')}</span><span><Leaf size={16}/>{t('Des matières choisies avec soin', 'خامات مختارة بعناية')}</span></div>
      <details className="detail-accordion"><summary>{t('Matière & entretien', 'الخامة والعناية')}<ChevronDown size={16}/></summary><p>{product[`material_${lang}`]}. {t('Lavage doux à 30 °C. Séchage à l’air libre. Repassage à basse température.', 'غسيل لطيف على ٣٠ درجة. تجفيف في الهواء وكي على حرارة منخفضة.')}</p></details>
      <details className="detail-accordion"><summary>{t('Livraison & retours', 'التوصيل والإرجاع')}<ChevronDown size={16}/></summary><p>{t(`Prix hors livraison. Les frais et le montant final apparaîtront dans le suivi après confirmation par la boutique. Paiement à la livraison en dinars algériens. Retours sous 14 jours : ${market.contact_email}.`, `السعر بدون رسوم التوصيل. ستظهر الرسوم والمبلغ النهائي في تتبع الطلب بعد تحديدها من المتجر. الدفع عند الاستلام بالدينار الجزائري. للإرجاع خلال ١٤ يوماً: ${market.contact_email}.`)}</p></details>
    </div>
  </div>
}
