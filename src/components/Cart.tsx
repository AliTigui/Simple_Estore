import { ArrowRight, Minus, Plus, ShoppingBag, Trash2, Truck } from 'lucide-react'
import { useStore } from '../store'
import { NativeButton } from './NativeButton'
import { invalidCartItem, remainingSizeStock } from '../../shared/inventory'

export function Cart({ onCheckout, onContinue }: { onCheckout: () => void; onContinue: () => void }) {
  const { cart, setCart, lang, t, money, subtotal, count, online } = useStore()
  const invalidStock = cart.some(item => invalidCartItem(item, cart))
  if (!cart.length) return <div className="empty-state"><ShoppingBag size={44} strokeWidth={1}/><h3>{t('De belles choses vous attendent.', 'قطع جميلة بانتظارك.')}</h3><p>{t('Votre panier est encore vide. Trouvons vos nouveaux essentiels.', 'سلتك فارغة. اكتشف قطعك الأساسية الجديدة.')}</p><NativeButton onPress={onContinue}>{t('Explorer la collection', 'اكتشف المجموعة')}</NativeButton></div>
  return <div className="cart-content">
    <div className="shipping-progress"><p><Truck size={17}/>{t('Livraison en Algérie', 'توصيل في الجزائر')}</p></div>
    <div className="cart-items">{cart.map((item, index) => <div className="cart-item" key={`${item.product.id}-${item.size}-${item.color.hex}`}>
      <img src={item.product.image} alt={item.product[`name_${lang}`]}/>
      <div className="cart-item-body"><h3>{item.product[`name_${lang}`]}</h3><p>{item.color[`name_${lang}`]} / {item.size}</p><strong>{money(item.product.price)}</strong>
        {invalidCartItem(item, cart) && <small className="form-error">{t('Stock ou option indisponible — ajustez votre panier', 'المخزون أو الخيار غير متاح — عدّل السلة')}</small>}
        <div className="cart-item-actions"><div className="quantity-control"><button aria-label={t('Diminuer', 'تقليل')} disabled={item.quantity === 1} onClick={() => setCart(current => current.map((c, i) => i === index ? { ...c, quantity: c.quantity - 1 } : c))}><Minus size={13}/></button><span>{item.quantity}</span><button aria-label={t('Augmenter', 'زيادة')} disabled={!remainingSizeStock(item.product, item.color.hex, item.size, cart) || item.quantity >= 20} onClick={() => setCart(current => current.map((c, i) => i === index ? { ...c, quantity: c.quantity + 1 } : c))}><Plus size={13}/></button></div><button className="remove-item" aria-label={t('Retirer cet article', 'حذف القطعة')} onClick={() => setCart(current => current.filter((_, i) => i !== index))}><Trash2 size={16}/></button></div>
      </div>
    </div>)}</div>
    <div className="cart-summary"><div className="summary-total"><span>{t('Sous-total produits', 'مجموع المنتجات')} ({count})</span><strong>{money(subtotal)}</strong></div><p className="checkout-hint">{t('Hors livraison. Les frais et le montant final apparaîtront dans le suivi après confirmation par la boutique.', 'بدون رسوم التوصيل. ستظهر الرسوم والمبلغ النهائي في تتبع الطلب بعد تحديدها من المتجر.')}</p>{invalidStock && <p className="form-error">{t('Ajustez les quantités au stock disponible.', 'عدّل الكميات حسب المخزون المتوفر.')}</p>}<NativeButton disabled={invalidStock || !online} onPress={onCheckout} icon={<ArrowRight size={17} color="white"/>}>{t('Passer ma commande', 'إتمام الطلب')}</NativeButton><p className="checkout-hint">{t('Paiement à la livraison · Simple et sécurisé', 'الدفع عند الاستلام · بسيط وآمن')}</p></div>
  </div>
}
