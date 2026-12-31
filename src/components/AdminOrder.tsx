import { useState, type FormEvent } from 'react'
import { api, json } from '../api'
import { statuses, useStore } from '../store'
import type { Order, OrderStatus } from '../types'
import { Modal } from './Modal'
import { incidentReasons } from '../customerStatus'

export function AdminOrder({ order, onSaved, onClose, onCustomerHistory }: { order: Order; onSaved: () => void; onClose: () => void; onCustomerHistory?: () => void }) {
  const { t, money, lang, setToast, shippingFee } = useStore()
  const [form, setForm] = useState({
    first_name: order.first_name, last_name: order.last_name || '', phone: order.phone || '',
    address: order.address || '', status: order.status, tracking_number: order.tracking_number, shipping: order.shipping_confirmed ? order.shipping : '',
    incident_reason: order.incident_reason || '', staff_note: order.staff_note || '',
  })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const change = (key: keyof typeof form, value: string) => setForm(current => ({ ...current, [key]: value }))
  const transitions: Record<OrderStatus, OrderStatus[]> = {
    pending: ['pending', 'preparing', 'shipped', 'delivered', 'cancelled'],
    preparing: ['pending', 'preparing', 'shipped', 'delivered', 'cancelled'],
    shipped: ['pending', 'preparing', 'shipped', 'delivered', 'returned'],
    delivered: ['delivered', 'returned'], cancelled: ['cancelled'], returned: ['returned'],
  }
  const submit = async (event: FormEvent) => {
    event.preventDefault(); setBusy(true); setError('')
    try {
      const { shipping, ...details } = form
      await api(`/admin/orders/${order.id}/`, json('PATCH', { ...details, ...(shipping !== '' ? { shipping } : {}) }))
      setToast(t('Commande mise à jour.', 'تم تحديث الطلب.')); onSaved()
    } catch (err) { setError(err instanceof Error ? err.message : 'Erreur') }
    finally { setBusy(false) }
  }
  return <Modal title={order.reference} onClose={onClose}>
    <div className="admin-order-detail">
      {onCustomerHistory && <button className="button outline customer-history-link" onClick={onCustomerHistory}>{t('Historique de ce client', 'سجل هذا العميل')}</button>}
      <div className="order-items-compact">{order.items.map(item => <div key={item.id}><img src={item.image} alt=""/><span>{item[`name_${lang}`]}<small>{item.size} · {item.color[`name_${lang}`]} · ×{item.quantity}</small></span><strong>{money(Number(item.price) * item.quantity)}</strong></div>)}</div>
      <form onSubmit={submit}>
        <div className="form-row"><label>{t('Prénom', 'الاسم الأول')}<input required maxLength={80} value={form.first_name} onChange={e => change('first_name', e.target.value)}/></label><label>{t('Nom', 'اسم العائلة')}<input required maxLength={80} value={form.last_name} onChange={e => change('last_name', e.target.value)}/></label></div>
        <label>{t('Numéro de téléphone', 'رقم الهاتف')}<input type="tel" required maxLength={25} dir="ltr" value={form.phone} onChange={e => change('phone', e.target.value)}/></label>
        <label>{t('Adresse de livraison', 'عنوان التوصيل')}<textarea required minLength={10} maxLength={500} rows={3} value={form.address} onChange={e => change('address', e.target.value)}/></label>
        <div className="form-row">
          <label>{t('Statut de la commande', 'حالة الطلب')}<select value={form.status} onChange={e => change('status', e.target.value)}>{transitions[order.status].map(s => <option key={s} value={s}>{t(...statuses[s] as [string, string])}</option>)}</select></label>
          <label>{t('Frais de livraison (DA)', 'رسوم التوصيل (د.ج)')}<input type="number" required={order.shipping_confirmed} min="0" max="9999.99" step=".01" placeholder={t('À définir', 'لم تحدد بعد')} value={form.shipping} onChange={e => change('shipping', e.target.value)}/><small>{t('Enregistrez un montant pour afficher le total au client dans le suivi. 0 = gratuit.', 'احفظ مبلغاً ليظهر الإجمالي للعميل في تتبع الطلب. 0 = مجاني.')}</small>{!order.shipping_confirmed && <button type="button" className="text-link" onClick={() => change('shipping', String(shippingFee))}>{t('Utiliser le tarif de référence', 'استخدام الرسوم المرجعية')} · {money(shippingFee)}</button>}</label>
        </div>
        <label>{t('Numéro de suivi transporteur', 'رقم تتبع الشحنة')}<input maxLength={100} value={form.tracking_number} onChange={e => change('tracking_number', e.target.value)}/></label>
        <fieldset className="order-private-fields"><legend>{t('Suivi interne — administration uniquement', 'متابعة داخلية — للإدارة فقط')}</legend>
          <label>{t('Motif de l’incident', 'سبب الحادثة')}<select value={form.incident_reason} onChange={e => change('incident_reason', e.target.value)}>{Object.entries(incidentReasons).map(([value, labels]) => <option value={value} key={value}>{t(...labels)}</option>)}</select></label>
          <label>{t('Note privée sur la commande', 'ملاحظة خاصة عن الطلب')}<textarea rows={3} maxLength={2000} value={form.staff_note} onChange={e => change('staff_note', e.target.value)}/></label>
        </fieldset>
        <div className="inventory-explainer">
          {form.status === 'delivered' ? t('Livrée = reçue par le client. Le stock physique est déduit une seule fois.', 'تم التسليم = استلم العميل الطلب. يخصم المخزون مرة واحدة.') : form.status === 'returned' ? t('Marquez « Retournée » à la réception du retour. Les articles livrés sont remis en stock une seule fois.', 'اختر «مرتجع» عند استلام القطع المرتجعة. تعاد القطع المسلمة إلى المخزون مرة واحدة.') : t('Les commandes en cours réservent les articles. L’annulation libère la réservation sans modifier le stock physique.', 'تحجز الطلبات الجارية القطع. الإلغاء يحرر الحجز دون تغيير المخزون الفعلي.')}
        </div>
        <div className="cart-summary"><div><span>{t('Sous-total produits', 'مجموع المنتجات')}</span><strong>{money(order.subtotal)}</strong></div><div><span>{t('Livraison', 'التوصيل')}</span><strong>{form.shipping === '' ? t('À définir', 'لم تحدد بعد') : money(form.shipping)}</strong></div>{form.shipping !== '' && <div className="summary-total"><span>{t('Total', 'المجموع')}</span><strong>{money(Number(order.subtotal) + Number(form.shipping))}</strong></div>}</div>
        {error && <p className="form-error" role="alert">{error}</p>}
        <button className="button primary full-width" disabled={busy}>{busy ? t('Enregistrement…', 'جارٍ الحفظ…') : t('Mettre à jour', 'تحديث الطلب')}</button>
      </form>
    </div>
  </Modal>
}
