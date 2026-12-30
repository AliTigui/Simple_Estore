import { useState, type FormEvent } from 'react'
import { ArrowLeft, Banknote, Check, CheckCircle2, Copy, LockKeyhole, Package, Truck } from 'lucide-react'
import { api, json } from '../api'
import { statuses, useStore } from '../store'
import type { Order } from '../types'
import { NativeButton } from './NativeButton'
import { checkoutKey, clearCheckoutAttempt } from '../checkoutAttempt'

export function Checkout({ onSuccess, onBack }: { onSuccess: (order: Order) => void; onBack: () => void }) {
  const { cart, setCart, subtotal, t, money, lang, refreshProducts, online } = useStore()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (busy || !cart.length || !online) return
    setBusy(true); setError('')
    const data = new FormData(event.currentTarget)
    try {
      const payload = {
        first_name: data.get('first_name'), last_name: data.get('last_name'), phone: data.get('phone'), address: data.get('address'),
        items: cart.map(item => ({ product_id: item.product.id, size: item.size, color_hex: item.color.hex, quantity: item.quantity })),
      }
      const order = await api<Order>('/orders/', { ...json('POST', payload), headers: { 'Idempotency-Key': checkoutKey(payload) } })
      clearCheckoutAttempt()
      setCart([]); void refreshProducts(); onSuccess(order)
    } catch (err) { setError(err instanceof Error && !err.message.includes('fetch') ? err.message : t('Connexion au serveur impossible. Votre panier est conservé. Réessayez dans un instant.', 'تعذر الاتصال بالخادم. تم الاحتفاظ بسلتك. يرجى المحاولة مجدداً.')); void refreshProducts() }
    finally { setBusy(false) }
  }
  return <div className="checkout-layout">
    <form className="checkout-form" onSubmit={submit}>
      <button className="text-link" type="button" onClick={onBack}><ArrowLeft size={15}/>{t('Retour au panier', 'العودة إلى السلة')}</button>
      <div className="section-number"><span>01</span><h3>{t('Vos coordonnées', 'معلوماتك')}</h3></div>
      <p className="muted">{t('Indiquez les coordonnées à utiliser pour cette livraison.', 'أدخل بيانات التواصل والعنوان لهذا التوصيل.')}</p>
      <div className="form-row"><label>{t('Prénom', 'الاسم الأول')}<input name="first_name" autoComplete="given-name" placeholder={t('Votre prénom', 'اسمك الأول')} maxLength={80} required/></label><label>{t('Nom', 'اسم العائلة')}<input name="last_name" autoComplete="family-name" placeholder={t('Votre nom', 'اسم العائلة')} maxLength={80} required/></label></div>
      <label>{t('Numéro de téléphone', 'رقم الهاتف')}<input name="phone" type="tel" autoComplete="tel" dir="ltr" placeholder="+213 6 12 34 56 78" maxLength={25} required/><small>{t('Numéro algérien : 05, 06, 07… ou +213. Pour vous joindre à la livraison.', 'رقم جزائري: 05، 06، 07… أو 213+. للتواصل معك عند التوصيل.')}</small></label>
      <label>{t('Adresse de livraison', 'عنوان التوصيل')}<textarea name="address" autoComplete="street-address" placeholder={t('Rue, numéro, commune, wilaya et code postal', 'الشارع، الرقم، البلدية، الولاية والرمز البريدي')} minLength={10} maxLength={500} rows={3} required/></label>
      <div className="section-number"><span>02</span><h3>{t('Paiement en toute simplicité', 'الدفع بكل سهولة')}</h3></div>
      <div className="payment-option"><Banknote size={25}/><div><strong>{t('Paiement à la livraison', 'الدفع عند الاستلام')}</strong><p>{t('Réglez en espèces à la réception de votre colis.', 'ادفع نقداً عند استلام طلبك.')}</p></div><CheckCircle2 size={19}/></div>
      {error && <div className="form-error error-box" role="alert">{error}</div>}
      <button className="button primary full-width" type="submit" disabled={busy || !cart.length || !online}>{busy ? t('Confirmation en cours…', 'جارٍ تأكيد الطلب…') : t('Confirmer ma commande', 'تأكيد الطلب')}<LockKeyhole size={16}/></button>
      <p className="checkout-hint">{t('Aucun compte nécessaire. Vos informations restent privées.', 'لا حاجة لإنشاء حساب. معلوماتك تبقى خاصة.')}</p>
    </form>
    <aside className="checkout-recap"><p className="eyebrow">{t('VOTRE SÉLECTION', 'اختياراتك')}</p>{cart.map((item, i) => <div className="recap-item" key={i}><div className="recap-photo"><img src={item.product.image} alt=""/><span>{item.quantity}</span></div><div><h4>{item.product[`name_${lang}`]}</h4><small>{item.size} / {item.color[`name_${lang}`]}</small></div><strong>{money(Number(item.product.price) * item.quantity)}</strong></div>)}<div className="cart-summary"><div className="summary-total"><span>{t('Sous-total produits', 'مجموع المنتجات')}</span><strong>{money(subtotal)}</strong></div><p className="checkout-hint">{t('Hors livraison. Retrouvez les frais et le montant final dans le suivi une fois fixés par la boutique.', 'بدون رسوم التوصيل. ستجد الرسوم والمبلغ النهائي في تتبع الطلب بعد تحديدها من المتجر.')}</p></div><p className="recap-delivery"><Truck size={19}/>{t('Délai confirmé par la boutique.', 'يؤكد المتجر موعد التوصيل.')}</p></aside>
  </div>
}

export function OrderProgress({ order }: { order: Order }) {
  const { t, lang, money } = useStore()
  const steps = ['pending', 'preparing', 'shipped', 'delivered'] as const
  const index = steps.indexOf(order.status as typeof steps[number])
  return <div className="order-progress">
    <div className="tracking-order-heading"><span>{order.reference}</span><span className={`status-pill ${order.status}`}>{t(...statuses[order.status] as [string, string])}</span></div>
    {order.status === 'returned' ? <p className="error-box">{t('Le retour de votre commande a été enregistré.', 'تم تسجيل إرجاع طلبك.')}</p> : order.status === 'cancelled' ? <p className="error-box">{t('Cette commande a été annulée. Contactez-nous pour toute question.', 'تم إلغاء هذا الطلب. تواصل معنا لأي استفسار.')}</p> : <ol className="tracking-steps">{steps.map((step, i) => <li key={step} className={i <= index ? 'complete' : ''}><span className="step-dot">{i <= index ? <Check size={14}/> : i + 1}</span><div><strong>{t(...statuses[step] as [string, string])}</strong>{i === index && <small>{t('Votre commande est à cette étape', 'طلبك في هذه المرحلة')}</small>}</div></li>)}</ol>}
    {order.tracking_number && <p className="tracking-number">{t('Numéro transporteur : ', 'رقم شركة التوصيل: ')}<strong>{order.tracking_number}</strong></p>}
    <div className="order-items-compact">{order.items.map(item => <div key={item.id}><img src={item.image} alt=""/><span>{item[`name_${lang}`]}<small>{item.size} · {item.color[`name_${lang}`]} · ×{item.quantity}</small></span><strong>{money(Number(item.price) * item.quantity)}</strong></div>)}</div>
    <div className="cart-summary order-payment"><div><span>{t('Sous-total produits', 'مجموع المنتجات')}</span><strong>{money(order.subtotal)}</strong></div>{order.shipping_confirmed ? <><div><span>{t('Frais de livraison', 'رسوم التوصيل')}</span><strong>{money(order.shipping)}</strong></div><div className="summary-total order-total"><span>{t('Total à la livraison', 'المجموع عند الاستلام')}</span><strong>{money(order.total)}</strong></div></> : <p className="checkout-hint">{t('Frais de livraison à confirmer par la boutique. Le montant final apparaîtra ici dès leur confirmation.', 'رسوم التوصيل بانتظار تحديدها من المتجر. سيظهر المبلغ النهائي هنا بعد تأكيدها.')}</p>}</div>
  </div>
}

export function Confirmation({ order, onContinue }: { order: Order; onContinue: () => void }) {
  const { t, setToast } = useStore()
  return <div className="confirmation"><span className="confirmation-icon"><Check size={30}/></span><p className="eyebrow">{t('MERCI POUR VOTRE CONFIANCE', 'شكراً لثقتك بنا')}</p><h2>{t(`C'est confirmé, ${order.first_name}.`, `تم تأكيد طلبك، ${order.first_name}.`)}</h2><p className="muted">{t('Vos nouveaux essentiels se préparent pour vous rejoindre. Conservez votre référence pour suivre leur voyage.', 'نجهز قطعك الجديدة لتصل إليك قريباً. احتفظ برقم الطلب لتتبع رحلته.')}</p><button className="copy-reference" onClick={async () => { try { await navigator.clipboard.writeText(order.reference); setToast(t('Référence copiée', 'تم نسخ رقم الطلب')) } catch { setToast(order.reference) } }}>{order.reference}<Copy size={15}/></button><OrderProgress order={order}/><NativeButton onPress={onContinue}>{t('Continuer à explorer', 'متابعة التسوق')}</NativeButton></div>
}

export function Tracking() {
  const { t } = useStore()
  const [order, setOrder] = useState<Order | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setBusy(true); setError(''); setOrder(null)
    const data = new FormData(event.currentTarget)
    try { setOrder(await api<Order>('/orders/track/', json('POST', { reference: data.get('reference'), phone: data.get('phone') }))) }
    catch (err) { setError(err instanceof Error ? err.message : t('Commande introuvable', 'لم يتم العثور على الطلب')) }
    finally { setBusy(false) }
  }
  return <div className="tracking-content"><div className="tracking-intro"><Package size={32} strokeWidth={1.3}/><h3>{t('Vos essentiels sont en chemin.', 'قطعك المفضلة في الطريق إليك.')}</h3><p>{t('Retrouvez votre commande avec sa référence et votre numéro de téléphone.', 'تتبع طلبك باستخدام رقم الطلب ورقم هاتفك.')}</p></div><form onSubmit={submit} className="tracking-form"><label>{t('Référence de commande', 'رقم الطلب')}<input name="reference" dir="ltr" placeholder="EP-XXXXXXXXXX" required maxLength={20}/></label><label>{t('Numéro de téléphone', 'رقم الهاتف')}<input name="phone" type="tel" dir="ltr" placeholder="06 12 34 56 78" required maxLength={25}/></label><button className="button primary full-width" disabled={busy}>{busy ? t('Recherche…', 'جارٍ البحث…') : t('Suivre ma commande', 'تتبع طلبي')}</button></form>{error && <p className="form-error error-box" role="alert">{error}</p>}{order && <OrderProgress order={order}/>}</div>
}
