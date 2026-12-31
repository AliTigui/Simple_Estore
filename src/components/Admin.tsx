import { useEffect, useState, type FormEvent } from 'react'
import { ArrowLeft, ArrowUpRight, Box, Check, ClipboardList, Edit3, Image, LayoutDashboard, LogOut, Package, Plus, Search, Settings2, Trash2, TrendingUp, Upload, Users, X } from 'lucide-react'
import { api, json } from '../api'
import { statuses, useStore } from '../store'
import type { Color, Order, OrderStatus, Product } from '../types'
import { Modal } from './Modal'
import { AdminOrder } from './AdminOrder'
import { StoreSettings } from './StoreSettings'
import { LandingEditor } from './LandingEditor'
import { AdminCustomers } from './AdminCustomers'
import { availableStock } from '../../shared/inventory'

const emptyProduct: Omit<Product, 'id'> = {
  name_fr: '', name_ar: '', description_fr: '', description_ar: '', category: 'tshirts', gender: 'unisex', price: 190,
  old_price: null, image: '', colors: [{ name_fr: 'Écru', name_ar: 'عاجي', hex: '#e6dfcf', stock: 0 }], sizes: ['TU'], size_type: 'standard', stock_by_color: true, stock_by_size: false,
  stock: 0, badge: '', material_fr: '', material_ar: '',
}

function allocateSizes(colors: Color[], sizes: string[]): Color[] {
  return colors.map(color => {
    const size_stock = Object.fromEntries(sizes.map(size => [
      size, color.size_stock?.[size] ?? Math.max(color.size_reserved?.[size] || 0, !color.size_stock && sizes.length === 1 ? color.stock || 0 : 0),
    ]))
    return { ...color, size_stock, stock: Object.values(size_stock).reduce((sum, quantity) => sum + quantity, 0) }
  })
}

function ProductEditor({ product, onSaved, onClose }: { product: Product | 'new'; onSaved: () => void; onClose: () => void }) {
  const { t, setToast, categories } = useStore()
  const [form, setForm] = useState<Omit<Product, 'id'>>(product === 'new' ? { ...emptyProduct, category: categories[1]?.id || '', colors: [...emptyProduct.colors] } : product)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [uploading, setUploading] = useState(false)
  const [dimensions, setDimensions] = useState(product !== 'new' && product.size_type === 'dimensions' ? product.sizes.join('\n') : '')
  const upload = async (file?: File) => {
    if (!file) return
    setUploading(true); setError('')
    try {
      const body = new FormData()
      body.append('image', file)
      const result = await api<{ image: string }>('/admin/images/', { method: 'POST', body })
      setForm(current => ({ ...current, image: result.image }))
    } catch (err) { setError(err instanceof Error ? err.message : 'Erreur') }
    finally { setUploading(false) }
  }
  const change = (key: keyof Omit<Product, 'id'>, value: unknown) => setForm(current => ({ ...current, [key]: value }))
  const changeSizes = (sizes: string[], size_type = form.size_type) => setForm(current => ({
    ...current, sizes, size_type, colors: current.stock_by_size ? allocateSizes(current.colors, sizes) : current.colors,
  }))
  const changeSizeStock = (index: number, size: string, stock: number) => setForm(current => ({
    ...current, colors: allocateSizes(current.colors.map((color, i) => i === index ? {
      ...color, size_stock: { ...color.size_stock, [size]: stock },
    } : color), current.sizes),
  }))
  const updateColor = (index: number, key: keyof Color, value: string | number) => change('colors', form.colors.map((color, i) => i === index ? { ...color, [key]: value } : color))
  const submit = async (event: FormEvent) => {
    event.preventDefault(); setBusy(true); setError('')
    try {
      await api(`/products/${product === 'new' ? '' : `${product.id}/`}`, json(product === 'new' ? 'POST' : 'PUT', { ...form, price: Number(form.price), old_price: form.old_price ? Number(form.old_price) : null }))
      setToast(t('Produit enregistré.', 'تم حفظ المنتج.')); onSaved()
    } catch (err) { setError(err instanceof Error ? err.message : t('Erreur lors de l’enregistrement.', 'حدث خطأ أثناء الحفظ.')) }
    finally { setBusy(false) }
  }
  return <Modal wide title={product === 'new' ? t('Une nouvelle pièce', 'إضافة منتج جديد') : t('Modifier la pièce', 'تعديل المنتج')} onClose={onClose}>
    <form className="product-editor" onSubmit={submit}>
      <div className="form-row"><label>{t('Nom en français', 'الاسم بالفرنسية')}<input required maxLength={160} value={form.name_fr} onChange={e => change('name_fr', e.target.value)}/></label><label>{t('Nom en arabe', 'الاسم بالعربية')}<input required dir="rtl" maxLength={160} value={form.name_ar} onChange={e => change('name_ar', e.target.value)}/></label></div>
      <div className="form-row"><label>{t('Description en français', 'الوصف بالفرنسية')}<textarea required value={form.description_fr} onChange={e => change('description_fr', e.target.value)} rows={3}/></label><label>{t('Description en arabe', 'الوصف بالعربية')}<textarea required dir="rtl" value={form.description_ar} onChange={e => change('description_ar', e.target.value)} rows={3}/></label></div>
      <div className="form-row thirds"><label>{t('Prix (DA)', 'السعر (د.ج)')}<input type="number" min="1" step=".01" max="9999999" required value={form.price} onChange={e => change('price', e.target.value)}/></label><label>{t('Ancien prix (optionnel)', 'السعر السابق (اختياري)')}<input type="number" min="1" step=".01" value={form.old_price || ''} onChange={e => change('old_price', e.target.value || null)}/></label><label>{form.stock_by_color ? t('Stock total (calculé)', 'إجمالي المخزون (محسوب)') : t('Stock physique', 'المخزون الفعلي')}<input type="number" min={form.reserved || 0} max="11999988" required readOnly={form.stock_by_color} value={form.stock_by_color ? form.colors.reduce((sum, color) => sum + (color.stock || 0), 0) : form.stock} onChange={e => change('stock', Number(e.target.value))}/><small>{form.reserved || 0} {t('réservées pour les commandes', 'محجوز للطلبات')}</small></label></div>
      <div className="form-row thirds"><label>{t('Catégorie', 'الفئة')}<select value={form.category} onChange={e => change('category', e.target.value)}>{categories.slice(1).map(c => <option key={c.id} value={c.id}>{t(c.fr, c.ar)}</option>)}</select></label><label>{t('Collection', 'المجموعة')}<select value={form.gender} onChange={e => change('gender', e.target.value)}><option value="femme">{t('Femme', 'نساء')}</option><option value="homme">{t('Homme', 'رجال')}</option><option value="unisex">{t('Unisexe', 'للجميع')}</option></select></label><label>{t('Badge', 'الوسم')}<select value={form.badge} onChange={e => change('badge', e.target.value)}><option value="">{t('Aucun', 'بدون')}</option><option value="new">{t('Nouveau', 'جديد')}</option><option value="bestseller">{t('Best-seller', 'الأكثر مبيعاً')}</option></select></label></div>
      <div className="image-upload-panel">
        <div className="image-upload-preview">{form.image ? <img src={form.image} alt={t('Aperçu du produit', 'معاينة المنتج')}/> : <Upload size={28}/>}</div>
        <div><label>{t('Ajouter une photo', 'إضافة صورة')}<input type="file" accept="image/jpeg,image/png,image/webp" disabled={uploading || busy} onChange={e => void upload(e.target.files?.[0])}/><small>{uploading ? t('Téléversement…', 'جارٍ رفع الصورة…') : t('JPEG, PNG ou WebP · 5 Mo maximum', 'JPEG أو PNG أو WebP · حتى 5 ميغابايت')}</small></label><label>{t('URL de la photo', 'رابط الصورة')}<input required value={form.image} disabled={uploading} onChange={e => change('image', e.target.value)} placeholder="https://…"/></label></div>
      </div>
      <div className="form-row"><label>{t('Matière en français', 'الخامة بالفرنسية')}<input maxLength={160} value={form.material_fr} onChange={e => change('material_fr', e.target.value)}/></label><label>{t('Matière en arabe', 'الخامة بالعربية')}<input maxLength={160} dir="rtl" value={form.material_ar} onChange={e => change('material_ar', e.target.value)}/></label></div>
      <fieldset className="editor-sizes"><legend>{t('Tailles et dimensions', 'المقاسات والأبعاد')}</legend>
        <label>{t('Type de taille', 'نوع المقاس')}<select value={form.size_type || 'standard'} onChange={e => changeSizes(e.target.value === 'standard' ? ['TU'] : dimensions.split('\n').map(s => s.trim()).filter(Boolean), e.target.value as Product['size_type'])}><option value="standard">{t('Tailles standard (TU, XS, S, M…)', 'مقاسات قياسية (TU, XS, S, M…)')}</option><option value="dimensions">{t('Dimensions / texte libre', 'الأبعاد / نص حر')}</option></select></label>
        {form.size_type === 'dimensions' ? <label>{t('Dimensions disponibles', 'الأبعاد المتوفرة')}<textarea dir="auto" required rows={3} value={dimensions} placeholder={'24 × 46 cm\n30 × 50 cm'} onChange={e => { setDimensions(e.target.value); changeSizes([...new Set(e.target.value.split('\n').map(s => s.trim()).filter(Boolean))]) }}/><small>{t('Une option par ligne, jusqu’à 20 options de 80 caractères. Ajoutez l’unité si nécessaire.', 'خيار واحد في كل سطر، حتى ٢٠ خياراً من ٨٠ حرفاً. أضف وحدة القياس عند الحاجة.')}</small></label> : <div className="size-options">{['TU','XS','S','M','L','XL','XXL'].map(size => <button type="button" aria-pressed={form.sizes.includes(size)} className={form.sizes.includes(size) ? 'selected' : ''} key={size} onClick={() => changeSizes(form.sizes.includes(size) ? form.sizes.filter(s => s !== size) : [...form.sizes, size])}>{size}</button>)}</div>}
        <label className="color-stock-toggle"><input type="checkbox" checked={Boolean(form.stock_by_size)} onChange={e => setForm(current => ({
          ...current, stock_by_size: e.target.checked, stock_by_color: e.target.checked || current.stock_by_color,
          colors: e.target.checked ? allocateSizes(current.colors, current.sizes) : current.colors.map(({ size_stock: _sizes, ...color }) => color),
        }))}/>{t('Gérer le stock par taille', 'إدارة المخزون حسب المقاس')}</label>
        {form.stock_by_size && <p className="muted">{t('Renseignez chaque taille dans les couleurs ci-dessous. 0 rend cette taille indisponible pour cette couleur. Les totaux sont calculés automatiquement.', 'أدخل كمية كل مقاس ضمن الألوان أدناه. الكمية 0 تعني أن المقاس غير متوفر لهذا اللون. تُحسب المجاميع تلقائياً.')}{product !== 'new' && !product.stock_by_size && ` ${t('Stock actuel à répartir :', 'المخزون الحالي للتوزيع:')} ${product.stock}.`}</p>}
      </fieldset>
      <fieldset className="editor-colors"><legend>{t('Couleurs et stock', 'الألوان والمخزون')}</legend>
        <label className="color-stock-toggle"><input type="checkbox" checked={Boolean(form.stock_by_color)} disabled={form.stock_by_size} onChange={e => setForm(current => ({ ...current, stock_by_color: e.target.checked, stock: current.stock_by_color ? current.colors.reduce((sum, c) => sum + (c.stock || 0), 0) : current.stock, colors: current.colors.map(c => ({ ...c, stock: Math.max(c.stock || 0, c.reserved || 0) })) }))}/>{t('Gérer le stock par couleur', 'إدارة المخزون حسب اللون')}</label>
        {form.stock_by_color && <p className="muted">{t('Saisissez les quantités physiques. Les réservations sont déduites du stock disponible pour chaque couleur.', 'أدخل الكميات الفعلية. تخصم الحجوزات من المخزون المتاح لكل لون.')}{product !== 'new' && !product.stock_by_color && ` ${t('Ancien stock total à répartir :', 'إجمالي المخزون السابق للتوزيع:')} ${product.stock}.`}</p>}
        {form.colors.map((color, index) => <div className={`editor-color-row ${form.stock_by_color ? 'with-color-stock' : ''}`} key={index}>
          <input type="color" aria-label={t('Couleur', 'اللون')} value={color.hex} onChange={e => updateColor(index, 'hex', e.target.value)}/>
          <input placeholder={t('Nom français', 'الاسم الفرنسي')} aria-label={t('Nom français de la couleur', 'اسم اللون بالفرنسية')} required maxLength={100} value={color.name_fr} onChange={e => updateColor(index, 'name_fr', e.target.value)}/>
          <input placeholder={t('Nom arabe', 'الاسم العربي')} aria-label={t('Nom arabe de la couleur', 'اسم اللون بالعربية')} required maxLength={100} value={color.name_ar} onChange={e => updateColor(index, 'name_ar', e.target.value)}/>
          {form.stock_by_color && <label className="color-stock-field">{form.stock_by_size ? t('Total couleur (calculé)', 'إجمالي اللون (محسوب)') : t('Stock physique', 'المخزون الفعلي')}<input aria-label={`${t('Stock physique', 'المخزون الفعلي')} — ${color.name_fr || index + 1}`} type="number" min={color.reserved || 0} max={999999} step={1} required readOnly={form.stock_by_size} value={color.stock ?? 0} onChange={e => updateColor(index, 'stock', Number(e.target.value))}/><small>{color.reserved || 0} {t('réservées', 'محجوز')} · {Math.max(0, (color.stock || 0) - (color.reserved || 0))} {t('disponibles', 'متاح')}</small></label>}
          <button type="button" className="icon-button" disabled={form.colors.length === 1 || Boolean(color.reserved)} onClick={() => change('colors', form.colors.filter((_, i) => i !== index))} aria-label={t('Retirer la couleur', 'حذف اللون')}><X size={16}/></button>
          {form.stock_by_size && <div className="size-stock-grid">{form.sizes.map(size => <label key={size}><bdi>{size}</bdi><input type="number" min={color.size_reserved?.[size] || 0} max={999999} step={1} required
            aria-label={`${t('Stock', 'المخزون')} ${size} — ${color.name_fr || index + 1}`} value={color.size_stock?.[size] ?? 0}
            onChange={e => changeSizeStock(index, size, Number(e.target.value))}/><small>{color.size_reserved?.[size] || 0} {t('réservées', 'محجوز')} · {Math.max(0, (color.size_stock?.[size] || 0) - (color.size_reserved?.[size] || 0))} {t('disponibles', 'متاح')}</small></label>)}</div>}
        </div>)}
        <button type="button" className="text-link" disabled={form.colors.length >= 12} onClick={() => { const colors = [...form.colors, { name_fr: '', name_ar: '', hex: '#b6aa92', stock: 0 }]; change('colors', form.stock_by_size ? allocateSizes(colors, form.sizes) : colors) }}><Plus size={14}/>{t('Ajouter une couleur', 'إضافة لون')}</button>
      </fieldset>
      {error && <p className="form-error error-box" role="alert">{error}</p>}
      <div className="editor-actions"><button type="button" className="button secondary" onClick={onClose}>{t('Annuler', 'إلغاء')}</button><button className="button primary" disabled={busy || uploading || !form.sizes.length || !form.category}>{busy ? t('Enregistrement…', 'جارٍ الحفظ…') : t('Enregistrer le produit', 'حفظ المنتج')}<Check size={16}/></button></div>
    </form>
  </Modal>
}

export function Admin({ onBack }: { onBack: () => void }) {
  const { authenticated, setAuthenticated, products, categories, refreshProducts, t, lang, money, setToast } = useStore()
  const [tab, setTab] = useState<'products' | 'orders' | 'customers' | 'settings' | 'landing'>('products')
  const [customerSearch, setCustomerSearch] = useState('')
  const [orders, setOrders] = useState<Order[]>([])
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<OrderStatus | ''>('')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [editing, setEditing] = useState<Product | 'new' | null>(null)
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null)
  const [deleting, setDeleting] = useState<Product | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const loadOrders = () => api<Order[]>('/admin/orders/').then(setOrders).catch(err => setError(err.message))
  useEffect(() => { if (authenticated) void loadOrders() }, [authenticated])
  const login = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setBusy(true); setError('')
    const data = new FormData(event.currentTarget)
    try {
      await api('/auth/session/')
      await api('/auth/login/', json('POST', { username: data.get('username'), password: data.get('password') }))
      setAuthenticated(true)
    } catch (err) { setError(err instanceof Error ? err.message : t('Connexion impossible.', 'تعذر تسجيل الدخول.')) }
    finally { setBusy(false) }
  }
  const remove = async () => {
    if (!deleting || busy) return
    setBusy(true); setError('')
    try { await api(`/products/${deleting.id}/`, { method: 'DELETE' }); await refreshProducts(); setDeleting(null); setToast(t('Produit supprimé.', 'تم حذف المنتج.')) }
    catch (err) { setError(err instanceof Error ? err.message : 'Erreur') }
    finally { setBusy(false) }
  }
  if (!authenticated) return <main className="admin-login-wrap"><div className="admin-login"><span className="admin-login-icon"><LayoutDashboard size={25}/></span><p className="eyebrow">MT_LUXE STUDIO</p><h1>{t('Bienvenue chez vous.', 'مرحباً بعودتك.')}</h1><p className="muted">{t('Connectez-vous pour gérer votre boutique.', 'سجل الدخول لإدارة متجرك.')}</p><form onSubmit={login}><label>{t('Identifiant', 'اسم المستخدم')}<input name="username" autoComplete="username" required/></label><label>{t('Mot de passe', 'كلمة المرور')}<input name="password" type="password" autoComplete="current-password" required/></label>{error && <p className="form-error" role="alert">{error}</p>}<button className="button primary full-width" disabled={busy}>{busy ? t('Connexion…', 'جارٍ تسجيل الدخول…') : t('Se connecter', 'تسجيل الدخول')}<ArrowUpRight size={17}/></button></form><button className="text-link" onClick={onBack}><ArrowLeft size={14}/>{t('Retour à la boutique', 'العودة إلى المتجر')}</button></div></main>
  const filteredProducts = products.filter(p => `${p.name_fr} ${p.name_ar}`.toLowerCase().includes(search.toLowerCase()))
  const filteredOrders = orders.filter(o => {
    const date = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Africa/Algiers' }).format(new Date(o.created_at))
    return `${o.reference} ${o.first_name} ${o.last_name} ${o.phone}`.toLowerCase().includes(search.toLowerCase())
      && (!statusFilter || o.status === statusFilter) && (!dateFrom || date >= dateFrom) && (!dateTo || date <= dateTo)
  })
  const revenue = orders.filter(o => o.status === 'delivered').reduce((sum, o) => sum + Number(o.total), 0)
  return <main className="admin-page container">
    <div className="admin-page-heading"><div><p className="eyebrow">MT_LUXE</p><h1>{t('Votre boutique, en un regard.', 'متجرك في لمحة.')}</h1><p className="muted">{t('Catalogue, stock et commandes.', 'الكتالوج والمخزون والطلبات.')}</p></div><button className="button secondary" onClick={async () => { try { await api('/auth/logout/', { method: 'POST' }); setAuthenticated(false) } catch (err) { setError(err instanceof Error ? err.message : 'Erreur') } }}><LogOut size={16}/>{t('Déconnexion', 'تسجيل الخروج')}</button></div>
    <div className="dashboard-stats"><div><TrendingUp size={20}/><span>{t('Ventes livrées', 'المبيعات المسلمة')}</span><strong>{money(revenue)}</strong></div><div><ClipboardList size={20}/><span>{t('Commandes à traiter', 'طلبات قيد المعالجة')}</span><strong>{orders.filter(o => o.status === 'pending' || o.status === 'preparing').length}</strong></div><div><Box size={20}/><span>{t('Pièces au catalogue', 'منتجات الكتالوج')}</span><strong>{products.length}</strong></div><div><Package size={20}/><span>{t('Stock total', 'إجمالي المخزون')}</span><strong>{products.reduce((sum, p) => sum + p.stock, 0)}</strong></div></div>
    <div className="admin-tabs"><button className={tab === 'products' ? 'active' : ''} onClick={() => { setTab('products'); setSearch('') }}><Box size={17}/>{t('Produits & stock', 'المنتجات والمخزون')}</button><button className={tab === 'orders' ? 'active' : ''} onClick={() => { setTab('orders'); setSearch(''); void loadOrders() }}><ClipboardList size={17}/>{t('Commandes', 'الطلبات')}<span>{orders.length}</span></button><button className={tab === 'customers' ? 'active' : ''} onClick={() => { setCustomerSearch(''); setTab('customers') }}><Users size={17}/>{t('Clients', 'العملاء')}</button><button className={tab === 'settings' ? 'active' : ''} onClick={() => setTab('settings')}><Settings2 size={17}/>{t('Catégories & livraison', 'الفئات والتوصيل')}</button><button className={tab === 'landing' ? 'active' : ''} onClick={() => setTab('landing')}><Image size={17}/>{t('Page d’accueil', 'الصفحة الرئيسية')}</button></div>
    {tab === 'customers' ? <AdminCustomers key={customerSearch} initialSearch={customerSearch}/> : tab === 'landing' ? <LandingEditor/> : tab === 'settings' ? <StoreSettings/> : <>
    <div className="admin-toolbar"><div className="admin-search"><Search size={17}/><input aria-label={t('Rechercher', 'بحث')} placeholder={tab === 'products' ? t('Rechercher une pièce…', 'البحث عن منتج…') : t('Référence, client ou téléphone…', 'رقم الطلب أو العميل أو الهاتف…')} value={search} onChange={e => setSearch(e.target.value)}/></div>{tab === 'products' && <button className="button primary" disabled={categories.length < 2} onClick={() => setEditing('new')}><Plus size={16}/>{t('Ajouter un produit', 'إضافة منتج')}</button>}</div>
    {tab === 'orders' ? <div className="order-filters">
      <label>{t('Filtrer par statut', 'تصفية حسب الحالة')}<select value={statusFilter} onChange={e => setStatusFilter(e.target.value as OrderStatus | '')}><option value="">{t('Tous les statuts', 'كل الحالات')}</option>{Object.entries(statuses).map(([key, label]) => <option value={key} key={key}>{t(...label as [string, string])}</option>)}</select></label>
      <label>{t('Du', 'من')}<input type="date" value={dateFrom} max={dateTo || undefined} onChange={e => setDateFrom(e.target.value)}/></label>
      <label>{t('Au', 'إلى')}<input type="date" value={dateTo} min={dateFrom || undefined} onChange={e => setDateTo(e.target.value)}/></label>
      <button className="text-link" onClick={() => { setSearch(''); setStatusFilter(''); setDateFrom(''); setDateTo('') }}>{t('Réinitialiser', 'إعادة ضبط')}<X size={14}/></button>
      <span role="status">{filteredOrders.length} {t('commande(s)', 'طلب')}</span>
    </div> : <p className="inventory-explainer">{t('Stock physique : déduit à la livraison, restauré au retour. Réservé : commandes en cours. Disponible : stock physique moins réservations.', 'المخزون الفعلي: يخصم عند التسليم ويعاد عند الإرجاع. المحجوز: للطلبات الجارية. المتاح: المخزون الفعلي ناقص المحجوز.')}</p>}
    {error && <p className="error-box form-error" role="alert">{error}</p>}
    <div className="admin-table-wrap">{tab === 'products' ? <table className="admin-table"><thead><tr><th>{t('Produit', 'المنتج')}</th><th>{t('Catégorie', 'الفئة')}</th><th>{t('Prix', 'السعر')}</th><th>{t('Stock physique', 'المخزون الفعلي')}</th><th>{t('Réservé', 'المحجوز')}</th><th>{t('Disponible', 'المتاح')}</th><th>{t('Actions', 'الإجراءات')}</th></tr></thead><tbody>{filteredProducts.map(product => <tr key={product.id}><td><div className="table-product"><img src={product.image} alt=""/><div><strong>{product[`name_${lang}`]}</strong><small>{product.sizes.join(' · ')}</small></div></div></td><td>{categories.find(c => c.id === product.category)?.[lang]}</td><td>{money(product.price)}</td><td><span className={`stock-badge ${product.stock < 10 ? 'low' : ''}`}>{product.stock} {t('en stock', 'متوفر')}</span></td><td>{product.reserved || 0}</td><td>{availableStock(product)}</td><td><div className="table-actions"><button className="icon-button" onClick={() => setEditing(product)} aria-label={t('Modifier', 'تعديل')}><Edit3 size={16}/></button><button className="icon-button delete" onClick={() => setDeleting(product)} aria-label={t('Supprimer', 'حذف')}><Trash2 size={16}/></button></div></td></tr>)}</tbody></table> : <table className="admin-table"><thead><tr><th>{t('Commande', 'الطلب')}</th><th>{t('Client', 'العميل')}</th><th>{t('Total', 'المجموع')}</th><th>{t('Statut', 'الحالة')}</th><th>{t('Détails', 'التفاصيل')}</th></tr></thead><tbody>{filteredOrders.map(order => <tr key={order.id}><td><strong>{order.reference}</strong><small className="table-date">{new Date(order.created_at).toLocaleDateString(lang === 'fr' ? 'fr-DZ' : 'ar-DZ')}</small></td><td>{order.first_name} {order.last_name}<small className="table-date" dir="ltr">{order.phone}</small></td><td>{money(order.total)}</td><td><span className={`status-pill ${order.status}`}>{t(...statuses[order.status] as [string, string])}</span></td><td><button className="icon-button" onClick={() => setSelectedOrder(order)} aria-label={t('Gérer la commande', 'إدارة الطلب')}><ArrowUpRight size={19}/></button></td></tr>)}</tbody></table>}
    {(tab === 'products' ? !filteredProducts.length : !filteredOrders.length) && <div className="empty-state compact"><Package size={35}/><h3>{t('Rien pour le moment.', 'لا توجد نتائج حالياً.')}</h3><p>{t('Vos résultats apparaîtront ici.', 'ستظهر النتائج هنا.')}</p></div>}</div>
    </>}
    {editing && <ProductEditor product={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); void refreshProducts() }}/>}
    {selectedOrder && <AdminOrder order={selectedOrder} onCustomerHistory={() => { setCustomerSearch(selectedOrder.phone || ''); setSelectedOrder(null); setTab('customers') }} onClose={() => setSelectedOrder(null)} onSaved={() => { setSelectedOrder(null); void loadOrders(); void refreshProducts() }}/>}
    {deleting && <Modal title={t('Supprimer cette pièce ?', 'حذف هذه القطعة؟')} onClose={() => setDeleting(null)}><div className="delete-confirm"><p>{t(`« ${deleting.name_fr} » sera retiré du catalogue. Les commandes existantes seront conservées.`, `سيتم حذف « ${deleting.name_ar} » من الكتالوج مع الاحتفاظ بالطلبات الحالية.`)}</p><div className="editor-actions"><button className="button secondary" onClick={() => setDeleting(null)}>{t('Annuler', 'إلغاء')}</button><button className="button danger" disabled={busy} onClick={remove}>{busy ? '…' : t('Supprimer', 'حذف')}</button></div>{error && <p className="form-error" role="alert">{error}</p>}</div></Modal>}
  </main>
}
