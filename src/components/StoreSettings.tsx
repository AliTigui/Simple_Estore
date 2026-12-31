import { useState, type FormEvent } from 'react'
import { Check, Edit3, Plus, Trash2, Truck, Tags, Store, FileText } from 'lucide-react'
import { api, json } from '../api'
import { useStore } from '../store'
import type { Category } from '../types'
import { BusinessSettings } from './BusinessSettings'
import { AdminViews, AdminViewPanel } from './AdminViews'

export function StoreSettings() {
  const { categories, shippingFee, refreshProducts, t, setToast } = useStore()
  const [fee, setFee] = useState(String(shippingFee))
  const [category, setCategory] = useState<Category>({ id: '', fr: '', ar: '' })
  const [editing, setEditing] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [view, setView] = useState<'categories' | 'delivery' | 'business' | 'policies'>('categories')
  const reset = () => { setCategory({ id: '', fr: '', ar: '' }); setEditing(false) }
  const saveFee = async (event: FormEvent) => {
    event.preventDefault(); setBusy(true); setError('')
    try {
      await api('/settings/delivery/', json('PATCH', { shipping_fee: fee }))
      await refreshProducts()
      setToast(t('Frais de livraison enregistrés.', 'تم حفظ رسوم التوصيل.'))
    } catch (err) { setError(err instanceof Error ? err.message : 'Erreur') }
    finally { setBusy(false) }
  }
  const saveCategory = async (event: FormEvent) => {
    event.preventDefault(); setBusy(true); setError('')
    try {
      await api(`/categories/${editing ? `${category.id}/` : ''}`, json(editing ? 'PATCH' : 'POST', category))
      await refreshProducts(); reset()
      setToast(t('Catégorie enregistrée.', 'تم حفظ الفئة.'))
    } catch (err) { setError(err instanceof Error ? err.message : 'Erreur') }
    finally { setBusy(false) }
  }
  const remove = async (id: string) => {
    setBusy(true); setError('')
    try {
      await api(`/categories/${id}/`, { method: 'DELETE' })
      await refreshProducts()
      if (category.id === id) reset()
      setToast(t('Catégorie supprimée.', 'تم حذف الفئة.'))
    } catch (err) { setError(err instanceof Error ? err.message : 'Erreur') }
    finally { setBusy(false) }
  }
  return <div className="store-settings">
    <AdminViews id="store-settings" label={t('Réglages de la boutique', 'إعدادات المتجر')} value={view} onChange={setView} items={[
      { value: 'categories', label: t('Catégories', 'الفئات'), icon: Tags },
      { value: 'delivery', label: t('Tarif de livraison', 'رسوم التوصيل'), icon: Truck },
      { value: 'business', label: t('Coordonnées', 'بيانات التواصل'), icon: Store },
      { value: 'policies', label: t('Conditions de vente', 'شروط البيع'), icon: FileText },
    ]}/>
    {error && <p role="alert" className="error-box form-error">{error}</p>}
    <BusinessSettings view={view}/>
    <AdminViewPanel id="store-settings" value="delivery" active={view === 'delivery'}>
    <section className="settings-card">
      <p className="eyebrow"><Truck size={16}/>{t('LIVRAISON', 'التوصيل')}</p>
      <h2>{t('Votre tarif, votre choix.', 'رسوم التوصيل حسب اختيارك.')}</h2>
      <p className="muted">{t('Gardez un tarif de référence pour la gestion. Pour chaque commande, saisissez les frais ou choisissez ce tarif, puis enregistrez : le client verra alors le montant final dans le suivi.', 'احفظ رسوماً مرجعية للإدارة. لكل طلب، أدخل رسوم التوصيل أو اختر هذا المبلغ ثم احفظ: سيظهر المبلغ النهائي للعميل في تتبع الطلب.')}</p>
      <form onSubmit={saveFee} className="delivery-settings-form">
        <label>{t('Tarif de livraison de référence (DA)', 'رسوم التوصيل المرجعية (د.ج)')}<input type="number" min="0" max="9999.99" step=".01" required value={fee} onChange={e => setFee(e.target.value)}/><small>{t('Ce tarif n’est jamais ajouté automatiquement. 0 DA pour une livraison gratuite.', 'لا يضاف هذا المبلغ تلقائياً. 0 د.ج للتوصيل المجاني.')}</small></label>
        <button className="button primary" disabled={busy}><Check size={16}/>{t('Enregistrer les frais', 'حفظ الرسوم')}</button>
      </form>
    </section>
    </AdminViewPanel>
    <AdminViewPanel id="store-settings" value="categories" active={view === 'categories'}>
    <section className="settings-card">
      <p className="eyebrow">{t('LE CATALOGUE', 'الكتالوج')}</p>
      <h2>{t('Vos catégories', 'فئاتك')}</h2>
      <p className="muted">{t('Elles apparaissent dans la boutique, les filtres et l’éditeur de produits.', 'تظهر الفئات في المتجر وخيارات التصفية ومحرر المنتجات.')}</p>
      <div className="category-management">{categories.filter(c => c.id !== 'all').map(c => <div className="category-management-row" key={c.id}><div><strong>{c.fr}</strong><span dir="rtl">{c.ar}</span><small>{c.id}</small></div><div className="table-actions"><button className="icon-button" disabled={busy} aria-label={`${t('Modifier la catégorie', 'تعديل الفئة')} ${c.fr}`} onClick={() => { setCategory(c); setEditing(true) }}><Edit3 size={16}/></button><button className="icon-button delete" disabled={busy} aria-label={`${t('Supprimer la catégorie', 'حذف الفئة')} ${c.fr}`} onClick={() => void remove(c.id)}><Trash2 size={16}/></button></div></div>)}</div>
      <form onSubmit={saveCategory} className="category-editor">
        <h3>{editing ? t('Modifier la catégorie', 'تعديل الفئة') : t('Ajouter une catégorie', 'إضافة فئة')}</h3>
        <div className="form-row thirds">
          <label>{t('Identifiant de catégorie', 'معرف الفئة')}<input required pattern="[a-z0-9_-]+" maxLength={60} disabled={editing} placeholder="vestes" value={category.id} onChange={e => setCategory({ ...category, id: e.target.value })}/></label>
          <label>{t('Nom de catégorie en français', 'اسم الفئة بالفرنسية')}<input required maxLength={100} value={category.fr} onChange={e => setCategory({ ...category, fr: e.target.value })}/></label>
          <label>{t('Nom de catégorie en arabe', 'اسم الفئة بالعربية')}<input required maxLength={100} dir="rtl" value={category.ar} onChange={e => setCategory({ ...category, ar: e.target.value })}/></label>
        </div>
        <div className="editor-actions">{editing && <button type="button" className="button secondary" onClick={reset}>{t('Annuler', 'إلغاء')}</button>}<button className="button primary" disabled={busy}><Plus size={16}/>{editing ? t('Enregistrer la catégorie', 'حفظ الفئة') : t('Ajouter la catégorie', 'إضافة الفئة')}</button></div>
      </form>
    </section>
    </AdminViewPanel>
  </div>
}
