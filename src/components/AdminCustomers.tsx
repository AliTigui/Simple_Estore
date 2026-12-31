import { useEffect, useState, type FormEvent } from 'react'
import { Search, ShieldCheck, ShieldX, Users } from 'lucide-react'
import { api, json } from '../api'
import { statuses, useStore } from '../store'
import type { Customer, CustomerDetail, CustomerReview, Order, PageResult } from '../types'
import { customerReviews, incidentReasons } from '../customerStatus'
import { Modal } from './Modal'
import { AdminOrder } from './AdminOrder'

export function AdminCustomers({ initialSearch = '' }: { initialSearch?: string }) {
  const { t, lang } = useStore()
  const [search, setSearch] = useState(initialSearch)
  const [review, setReview] = useState('')
  const [page, setPage] = useState(1)
  const [data, setData] = useState<PageResult<Customer> | null>(null)
  const [selected, setSelected] = useState<number | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [version, setVersion] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    setLoading(true); setError('')
    const timer = window.setTimeout(() => {
      const params = new URLSearchParams({ search, review_status: review, page: String(page) })
      void api<PageResult<Customer>>(`/admin/customers/?${params}`, { signal: controller.signal })
        .then(setData)
        .catch(err => { if (!controller.signal.aborted) setError(err.message) })
        .finally(() => { if (!controller.signal.aborted) setLoading(false) })
    }, 250)
    return () => { clearTimeout(timer); controller.abort() }
  }, [search, review, page, version])
  return <section className="admin-customers">
    <div className="customer-section-heading"><div><h2>{t('Historique des clients', 'سجل العملاء')}</h2><p className="muted">{t('Dossiers regroupés par numéro de téléphone. Notes et évaluations visibles uniquement par l’administration.', 'تُجمع الملفات حسب رقم الهاتف. الملاحظات والتقييمات متاحة للإدارة فقط.')}</p></div><Users size={26}/></div>
    <div className="customer-filters">
      <label>{t('Rechercher un client', 'البحث عن عميل')}<div className="admin-search"><Search size={17}/><input type="search" aria-label={t('Rechercher un client', 'البحث عن عميل')} placeholder={t('Nom, prénom ou téléphone…', 'الاسم أو رقم الهاتف…')} value={search} onChange={e => { setSearch(e.target.value); setPage(1) }}/></div></label>
      <label>{t('État du client', 'تقييم العميل')}<select value={review} onChange={e => { setReview(e.target.value); setPage(1) }}><option value="">{t('Tous les clients', 'جميع العملاء')}</option>{Object.entries(customerReviews).map(([value, labels]) => <option key={value} value={value}>{t(...labels)}</option>)}</select></label>
    </div>
    {error ? <div className="error-box" role="alert"><p>{error}</p><button className="text-link" onClick={() => setVersion(v => v + 1)}>{t('Réessayer', 'إعادة المحاولة')}</button></div> : loading ? <p className="catalog-status" role="status">{t('Chargement des clients…', 'جارٍ تحميل العملاء…')}</p> : <>
      <p className="muted" role="status">{data?.count || 0} {t('client(s)', 'عميل')}</p>
      {data?.results.length ? <div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>{t('Client', 'العميل')}</th><th>{t('État', 'التقييم')}</th><th>{t('Commandes', 'الطلبات')}</th><th>{t('Livrées', 'المسلمة')}</th><th>{t('Retournées', 'المرتجعة')}</th><th>{t('Refus signalés', 'حالات رفض مسجلة')}</th><th>{t('Historique', 'السجل')}</th></tr></thead><tbody>
        {data.results.map(customer => <tr key={customer.id}><td><strong>{customer.first_name} {customer.last_name}</strong><small className="table-date" dir="ltr">{customer.phone}</small>{customer.last_order_at && <small className="table-date">{new Date(customer.last_order_at).toLocaleDateString(lang === 'ar' ? 'ar-DZ' : 'fr-DZ')}</small>}</td><td><span className={`customer-badge ${customer.review_status}`}>{t(...customerReviews[customer.review_status])}</span></td><td>{customer.total_orders}</td><td>{customer.delivered_orders}</td><td>{customer.returned_orders}</td><td>{customer.refused_orders}</td><td><button className="button outline" onClick={() => setSelected(customer.id)}>{t('Voir le dossier', 'عرض الملف')}</button></td></tr>)}
      </tbody></table></div> : <div className="empty-state compact"><Users size={32}/><h3>{t('Aucun client trouvé.', 'لم يتم العثور على عملاء.')}</h3></div>}
      {data && data.count > 20 && <div className="customer-pagination"><button className="button outline" disabled={!data.previous} onClick={() => setPage(p => p - 1)}>{t('Précédent', 'السابق')}</button><span>{page} / {Math.ceil(data.count / 20)}</span><button className="button outline" disabled={!data.next} onClick={() => setPage(p => p + 1)}>{t('Suivant', 'التالي')}</button></div>}
    </>}
    {selected !== null && <CustomerHistory id={selected} onClose={() => setSelected(null)} onChanged={() => setVersion(v => v + 1)}/>}
  </section>
}

function CustomerHistory({ id, onClose, onChanged }: { id: number; onClose: () => void; onChanged: () => void }) {
  const { t, lang, money, setToast, refreshProducts } = useStore()
  const [customer, setCustomer] = useState<CustomerDetail | null>(null)
  const [orders, setOrders] = useState<PageResult<Order> | null>(null)
  const [orderPage, setOrderPage] = useState(1)
  const [version, setVersion] = useState(0)
  const [notes, setNotes] = useState('')
  const [review, setReview] = useState<CustomerReview>('normal')
  const [error, setError] = useState('')
  const [ordersError, setOrdersError] = useState('')
  const [busy, setBusy] = useState(false)
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null)
  const date = (value: string) => new Date(value).toLocaleString(lang === 'ar' ? 'ar-DZ' : 'fr-DZ')
  useEffect(() => {
    const controller = new AbortController()
    setError('')
    void api<CustomerDetail>(`/admin/customers/${id}/`, { signal: controller.signal })
      .then(data => { setCustomer(data); setNotes(data.notes); setReview(data.review_status) })
      .catch(err => { if (!controller.signal.aborted) setError(err.message) })
    return () => controller.abort()
  }, [id, version])
  useEffect(() => {
    const controller = new AbortController()
    setOrders(null); setOrdersError('')
    void api<PageResult<Order>>(`/admin/customers/${id}/orders/?page=${orderPage}`, { signal: controller.signal })
      .then(setOrders).catch(err => { if (!controller.signal.aborted) setOrdersError(err.message) })
    return () => controller.abort()
  }, [id, orderPage, version])
  const save = async (nextStatus: CustomerReview) => {
    if (busy) return
    setBusy(true); setError('')
    try {
      const data = await api<CustomerDetail>(`/admin/customers/${id}/`, json('PATCH', { review_status: nextStatus, notes }))
      setCustomer(data); setReview(data.review_status); setNotes(data.notes); onChanged()
      setToast(t('Dossier client enregistré.', 'تم حفظ ملف العميل.'))
    } catch (err) { setError(err instanceof Error ? err.message : 'Erreur') }
    finally { setBusy(false) }
  }
  const submit = (event: FormEvent) => { event.preventDefault(); void save(review) }
  if (selectedOrder) return <AdminOrder order={selectedOrder} onClose={() => setSelectedOrder(null)} onSaved={() => { setSelectedOrder(null); setVersion(v => v + 1); onChanged(); void refreshProducts() }}/>
  return <Modal wide title={t('Dossier client', 'ملف العميل')} onClose={onClose}><div className="customer-detail">
    {error && <div className="form-error error-box" role="alert">{error}{!customer && <button className="text-link" onClick={() => setVersion(v => v + 1)}>{t('Réessayer', 'إعادة المحاولة')}</button>}</div>}
    {!customer ? !error && <p role="status">{t('Chargement…', 'جارٍ التحميل…')}</p> : <>
      <div className="customer-identity"><div><h2>{customer.first_name} {customer.last_name}</h2><p dir="ltr">{customer.phone}</p></div><span className={`customer-badge ${customer.review_status}`}>{t(...customerReviews[customer.review_status])}</span></div>
      <div className="customer-statistics">{([
        [t('Commandes', 'الطلبات'), customer.total_orders], [t('Livrées', 'المسلمة'), customer.delivered_orders],
        [t('Retournées', 'المرتجعة'), customer.returned_orders], [t('Annulées', 'الملغاة'), customer.cancelled_orders],
        [t('Refus signalés', 'حالات رفض مسجلة'), customer.refused_orders], [t('En cours', 'قيد المعالجة'), customer.active_orders],
      ] as const).map(([label, value]) => <div key={label}><span>{label}</span><strong>{value}</strong></div>)}</div>
      <p className="muted">{t('Les retours et annulations ne sont pas automatiquement des refus. Le motif est renseigné dans chaque commande.', 'لا تُعد كل حالات الإرجاع والإلغاء رفضاً للاستلام. يُسجل السبب في كل طلب.')}</p>
      <form className="customer-review-form" onSubmit={submit}>
        <label>{t('Évaluation interne', 'التقييم الداخلي')}<select disabled={busy} value={review} onChange={e => setReview(e.target.value as CustomerReview)}>{Object.entries(customerReviews).map(([value, labels]) => <option key={value} value={value}>{t(...labels)}</option>)}</select></label>
        <label>{t('Notes privées sur le client', 'ملاحظات خاصة عن العميل')}<textarea disabled={busy} rows={4} maxLength={2000} value={notes} onChange={e => setNotes(e.target.value)} placeholder={t('Échanges, incidents ou raison du blocage…', 'التواصل أو الحوادث أو سبب الحظر…')}/></label>
        <div className="customer-actions"><button className="button primary" disabled={busy}>{busy ? t('Enregistrement…', 'جارٍ الحفظ…') : t('Enregistrer le dossier', 'حفظ الملف')}</button><button type="button" className={`button ${customer.review_status === 'blocked' ? 'outline' : 'danger'}`} disabled={busy} onClick={() => void save(customer.review_status === 'blocked' ? 'normal' : 'blocked')}>{customer.review_status === 'blocked' ? <ShieldCheck size={17}/> : <ShieldX size={17}/>} {customer.review_status === 'blocked' ? t('Débloquer ce numéro', 'إلغاء حظر الرقم') : t('Bloquer ce numéro', 'حظر الرقم')}</button></div>
        <p className="muted">{customer.review_status === 'blocked' ? t('Ce numéro ne peut plus passer de nouvelle commande. Les commandes existantes restent accessibles à la gestion.', 'لا يمكن لهذا الرقم تقديم طلبات جديدة. تظل الطلبات السابقة متاحة للإدارة.') : t('Le blocage empêche les nouvelles commandes avec ce numéro, y compris au format +213.', 'يمنع الحظر الطلبات الجديدة بهذا الرقم، بما في ذلك صيغة ‎+213.')}</p>
      </form>
      <section className="customer-order-history"><h3>{t('Historique des commandes', 'سجل الطلبات')}</h3>
        {ordersError ? <p className="form-error" role="alert">{ordersError}<button className="text-link" onClick={() => setVersion(v => v + 1)}>{t('Réessayer', 'إعادة المحاولة')}</button></p> : !orders ? <p role="status">{t('Chargement…', 'جارٍ التحميل…')}</p> : <>
          {orders.results.map(order => <article className="customer-order-card" key={order.id}>
            <div className="customer-order-heading"><strong>{order.reference}</strong><span className={`status-pill ${order.status}`}>{t(...statuses[order.status] as [string, string])}</span></div>
            <p className="muted">{date(order.created_at)} · {order.first_name} {order.last_name}</p>
            <ul>{order.items.map(item => <li key={item.id}>{item[`name_${lang}`]} · <bdi>{item.size}</bdi> · {item.color[`name_${lang}`]} · ×{item.quantity}</li>)}</ul>
            {order.incident_reason && <p className="customer-incident">{t('Motif : ', 'السبب: ')}{t(...incidentReasons[order.incident_reason])}</p>}
            {order.staff_note && <p className="policy-text muted">{order.staff_note}</p>}
            <div className="customer-order-heading"><span>{money(order.total)}{!order.shipping_confirmed && ` ${t('(hors livraison)', '(بدون التوصيل)')}`}</span><button className="button outline" onClick={() => setSelectedOrder(order)}>{t('Gérer la commande', 'إدارة الطلب')}</button></div>
          </article>)}
          {!orders.count && <p className="muted">{t('Aucune commande.', 'لا توجد طلبات.')}</p>}
          {orders.count > 20 && <div className="customer-pagination"><button className="button outline" disabled={!orders.previous} onClick={() => setOrderPage(p => p - 1)}>{t('Commandes précédentes', 'الطلبات السابقة')}</button><span>{orderPage} / {Math.ceil(orders.count / 20)}</span><button className="button outline" disabled={!orders.next} onClick={() => setOrderPage(p => p + 1)}>{t('Commandes suivantes', 'الطلبات التالية')}</button></div>}
        </>}
      </section>
      {customer.activities.length > 0 && <section className="customer-review-history"><h3>{t('Dernières modifications du dossier', 'آخر تعديلات الملف')}</h3>{customer.activities.map(activity => <article key={activity.id}><strong>{t(...customerReviews[activity.previous_status])} → {t(...customerReviews[activity.review_status])}</strong><p className="muted">{date(activity.created_at)} · {activity.actor_name || t('Administrateur supprimé', 'مسؤول محذوف')}</p>{activity.notes && <p className="policy-text">{activity.notes}</p>}</article>)}</section>}
    </>}
  </div></Modal>
}
