import { useEffect, useState, type FormEvent } from 'react'
import { api, json } from '../api'
import { useStore } from '../store'
import type { StoreProfile } from '../../shared/profile'
import { AdminViewPanel } from './AdminViews'

export function BusinessSettings({ view }: { view: string }) {
  const { setProfile, t, setToast } = useStore()
  const [draft, setDraft] = useState<StoreProfile | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const load = () => {
    setError('')
    void api<StoreProfile>('/settings/profile/').then(setDraft).catch(err => setError(err.message))
  }
  useEffect(load, [])
  const save = async (event: FormEvent) => {
    event.preventDefault()
    if (!draft || busy) return
    setBusy(true); setError('')
    try {
      const data = await api<StoreProfile>('/settings/profile/', json('PUT', draft))
      setDraft(data); setProfile(data)
      setToast(t('Informations de la boutique enregistrées.', 'تم حفظ معلومات المتجر.'))
    } catch (err) { setError(err instanceof Error ? err.message : 'Erreur') }
    finally { setBusy(false) }
  }
  return <>{(['business', 'policies'] as const).map(section => <AdminViewPanel key={section} id="store-settings" value={section} active={view === section}>
    <section className="settings-card business-settings">
    <p className="eyebrow">MT_LUXE</p><h2>{section === 'business' ? t('Informations de la boutique', 'معلومات المتجر') : t('Livraison, retours & échanges', 'التوصيل والإرجاع والاستبدال')}</h2>
    <p className="muted">{section === 'business' ? t('Les coordonnées affichées aux clients pour contacter votre boutique.', 'بيانات التواصل المعروضة للعملاء للتواصل مع متجرك.') : t('Renseignez les délais, les zones de livraison et les conditions réellement proposés par votre boutique.', 'أدخل مواعيد ومناطق التوصيل والشروط الفعلية التي يقدمها متجرك.')}</p>
    {error && <p className="form-error error-box" role="alert">{error}</p>}
    {!draft ? error ? <button className="button outline" onClick={load}>{t('Réessayer', 'إعادة المحاولة')}</button> : <p role="status">{t('Chargement…', 'جارٍ التحميل…')}</p> : <form onSubmit={save}>
      <fieldset disabled={busy}>
        {section === 'business' ? <>
        <div className="form-row">
          <label>{t('Nom légal de l’entreprise', 'الاسم القانوني للمؤسسة')}<input maxLength={160} value={draft.legal_name} onChange={e => setDraft({ ...draft, legal_name: e.target.value })}/></label>
          <label>{t('Adresse professionnelle', 'العنوان المهني')}<input maxLength={500} value={draft.address} onChange={e => setDraft({ ...draft, address: e.target.value })}/></label>
        </div>
        <div className="form-row">
          <label>{t('Email de contact', 'البريد الإلكتروني للتواصل')}<input type="email" dir="ltr" maxLength={254} value={draft.email} onChange={e => setDraft({ ...draft, email: e.target.value })}/></label>
          <label>{t('Téléphone de contact', 'رقم الهاتف للتواصل')}<input type="tel" dir="ltr" maxLength={25} value={draft.phone} onChange={e => setDraft({ ...draft, phone: e.target.value })}/></label>
        </div>
        </> : (['delivery', 'returns'] as const).map(field => <div className="form-row" key={field}>{(['fr', 'ar'] as const).map(language => <label key={language}>{field === 'delivery' ? t('Délais et zones de livraison', 'مواعيد ومناطق التوصيل') : t('Conditions de retour et d’échange', 'شروط الإرجاع والاستبدال')} · {language === 'fr' ? 'FR' : 'العربية'}<textarea rows={4} maxLength={1500} dir={language === 'ar' ? 'rtl' : 'ltr'} value={draft[field][language]} onChange={e => setDraft({ ...draft, [field]: { ...draft[field], [language]: e.target.value } })}/></label>)}</div>)}
      </fieldset>
      <button className="button primary" disabled={busy}>{busy ? t('Enregistrement…', 'جارٍ الحفظ…') : t('Enregistrer les informations', 'حفظ المعلومات')}</button>
    </form>}
    </section>
  </AdminViewPanel>)}</>
}
