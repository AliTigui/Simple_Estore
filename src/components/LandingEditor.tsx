import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react'
import { flushSync } from 'react-dom'
import { Check, ImagePlus, Monitor, Smartphone, Undo2, Type, Captions, Eye } from 'lucide-react'
import { api, json } from '../api'
import { useStore } from '../store'
import type { Lang } from '../types'
import type { BilingualText, LandingContent } from '../../shared/landing'
import { LandingHero } from './LandingSections'
import { AdminViews, AdminViewPanel } from './AdminViews'

type LandingView = 'content' | 'image' | 'mobile_image' | 'captions' | 'preview'

type TextField = { key: string; fr: string; ar: string; multiline?: boolean; required?: boolean }
const commonFields: TextField[] = [
  { key: 'eyebrow', fr: 'Petit titre', ar: 'العنوان الصغير' },
  { key: 'title', fr: 'Titre principal', ar: 'العنوان الرئيسي', required: true },
  { key: 'highlight', fr: 'Deuxième ligne du titre', ar: 'السطر الثاني للعنوان' },
  { key: 'description', fr: 'Texte de présentation', ar: 'النص التعريفي', multiline: true },
  { key: 'button_label', fr: 'Texte du bouton', ar: 'نص الزر' },
  { key: 'image_alt', fr: 'Description accessible de la photo', ar: 'وصف الصورة لإمكانية الوصول' },
]
const heroFields: TextField[] = [
  { key: 'note', fr: 'Note sous le bouton', ar: 'ملاحظة أسفل الزر' },
  { key: 'image_top', fr: 'Texte en haut de la photo', ar: 'النص أعلى الصورة' },
  { key: 'image_eyebrow', fr: 'Petit titre sur la photo', ar: 'العنوان الصغير على الصورة' },
  { key: 'image_title', fr: 'Titre sur la photo', ar: 'العنوان على الصورة' },
  { key: 'image_side', fr: 'Texte vertical sur la photo', ar: 'النص العمودي على الصورة' },
]

export function LandingEditor() {
  const { refreshLanding, t } = useStore()
  const [initial, setInitial] = useState<LandingContent | null>(null)
  const [error, setError] = useState('')
  const load = () => {
    setError('')
    void refreshLanding().then(setInitial).catch(err => setError(err.message))
  }
  useEffect(load, [refreshLanding])
  if (initial) return <LandingForm initial={initial}/>
  return <div className="settings-card">{error ? <><p className="form-error" role="alert">{error}</p><button className="button secondary" onClick={load}>{t('Réessayer', 'إعادة المحاولة')}</button></> : <p role="status">{t('Chargement de la page d’accueil…', 'جارٍ تحميل الصفحة الرئيسية…')}</p>}</div>
}

function LandingForm({ initial }: { initial: LandingContent }) {
  const { t, lang, setLanding, setToast } = useStore()
  const [saved, setSaved] = useState(initial)
  const [draft, setDraft] = useState(initial)
  const section = 'hero'
  const [previewLang, setPreviewLang] = useState<Lang>(lang)
  const [mobile, setMobile] = useState(false)
  const [busy, setBusy] = useState(false)
  const [uploading, setUploading] = useState('')
  const [error, setError] = useState('')
  const current = draft[section]
  const [view, setView] = useState<LandingView>('content')
  const dirty = JSON.stringify(draft) !== JSON.stringify(saved)
  const change = (key: string, value: unknown) => setDraft(previous => ({ ...previous, [section]: { ...previous[section], [key]: value } }))
  const changeText = (key: string, language: Lang, value: string) => {
    const text = (current as unknown as Record<string, BilingualText>)[key]
    change(key, { ...text, [language]: value })
  }
  const upload = async (key: 'image' | 'mobile_image', file?: File) => {
    if (!file) return
    const target = section
    setUploading(key); setError('')
    try {
      const body = new FormData()
      body.append('image', file); body.append('purpose', 'landing')
      const result = await api<{ image: string }>('/admin/images/', { method: 'POST', body })
      setDraft(previous => ({ ...previous, [target]: { ...previous[target], [key]: result.image } }))
    } catch (err) { setError(err instanceof Error ? err.message : 'Erreur') }
    finally { setUploading('') }
  }
  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (busy || uploading) return
    // Reveal the field's view before native validation focuses it.
    const invalid = Array.from(event.currentTarget.elements).find(
      (element): element is HTMLInputElement | HTMLTextAreaElement =>
        (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement) && !element.validity.valid,
    )
    if (invalid) {
      flushSync(() => setView(invalid.closest<HTMLElement>('[data-view]')!.dataset.view as LandingView))
      invalid.reportValidity()
      return
    }
    setBusy(true); setError('')
    try {
      const data = await api<LandingContent>('/settings/landing/', json('PUT', draft))
      setSaved(data); setDraft(data); setLanding(data)
      setToast(t('Page d’accueil publiée.', 'تم نشر الصفحة الرئيسية.'))
    } catch (err) { setError(err instanceof Error ? err.message : 'Erreur') }
    finally { setBusy(false) }
  }
  const textViews = [
    { value: 'content' as const, title: t('Textes & liens', 'النصوص والروابط'), fields: [...commonFields.filter(field => field.key !== 'image_alt'), heroFields[0]] },
    { value: 'captions' as const, title: t('Textes sur les photos', 'النصوص على الصور'), fields: [commonFields[5], ...heroFields.slice(1)] },
  ]
  return <div className="landing-editor">
    <div className="landing-editor-heading"><div><p className="eyebrow">{t('VOTRE VITRINE', 'واجهة متجرك')}</p><h2>{t('Une page à votre image.', 'صفحة تعبّر عن متجرك.')}</h2><p className="muted">{t('Photos, textes français et arabes, boutons et cadrage. Vos modifications restent en aperçu jusqu’à leur publication.', 'صور ونصوص فرنسية وعربية وأزرار وتأطير الصور. تبقى التغييرات في المعاينة حتى نشرها.')}</p></div><a href="/" target="_blank" rel="noreferrer" className="button outline">{t('Voir le site', 'عرض الموقع')}</a></div>
    <AdminViews id="landing-editor" label={t('Éditer la page d’accueil', 'تحرير الصفحة الرئيسية')} value={view} onChange={setView} items={[
      { value: 'content', label: t('Textes & liens', 'النصوص والروابط'), icon: Type },
      { value: 'image', label: t('Photo principale', 'الصورة الرئيسية'), icon: Monitor },
      { value: 'mobile_image', label: t('Photo mobile', 'صورة الهاتف'), icon: Smartphone },
      { value: 'captions', label: t('Textes sur les photos', 'النصوص على الصور'), icon: Captions },
      { value: 'preview', label: t('Aperçu', 'المعاينة'), icon: Eye },
    ]}/>
    <form id="landing-form" onSubmit={save} noValidate>
      <fieldset disabled={busy || Boolean(uploading)} className="landing-fields">
          {(['image', 'mobile_image'] as const).map(key => {
            const isMobile = key === 'mobile_image'
            const title = isMobile ? t('Photo mobile (optionnelle)', 'صورة الهاتف (اختيارية)') : t('Photo principale', 'الصورة الرئيسية')
            const x = isMobile ? current.mobile_image_x : current.image_x
            const y = isMobile ? current.mobile_image_y : current.image_y
            return <AdminViewPanel key={key} id="landing-editor" value={key} active={view === key}>
              <section className="landing-image-editor landing-image-view">
              <h3>{title}</h3>
              <div className="landing-photo-preview"><img src={current[key] || current.image} style={{ objectPosition: `${x}% ${y}%` }} alt={title}/></div>
              <label><ImagePlus size={16}/>{isMobile ? t('Importer la photo mobile', 'رفع صورة الهاتف') : t('Importer la photo principale', 'رفع الصورة الرئيسية')}<input type="file" accept="image/jpeg,image/png,image/webp" onChange={e => void upload(key, e.target.files?.[0])}/><small>{uploading === key ? t('Téléversement…', 'جارٍ رفع الصورة…') : t('JPEG, PNG ou WebP · 5 Mo maximum', 'JPEG أو PNG أو WebP · حتى 5 ميغابايت')}</small></label>
              <label>{isMobile ? t('URL de la photo mobile', 'رابط صورة الهاتف') : t('URL de la photo principale', 'رابط الصورة الرئيسية')}<input required={!isMobile} maxLength={1000} value={current[key]} onChange={e => change(key, e.target.value)} placeholder={isMobile ? t('Vide = même photo que sur ordinateur', 'فارغ = نفس صورة الحاسوب') : 'https://…'}/></label>
              {isMobile && current.mobile_image && <button type="button" className="text-link" onClick={() => change('mobile_image', '')}>{t('Utiliser la photo principale', 'استخدام الصورة الرئيسية')}</button>}
              <div className="form-row">
                <label>{t('Cadrage horizontal', 'التأطير الأفقي')} · {x}%<input aria-label={`${title} — ${t('Cadrage horizontal', 'التأطير الأفقي')}`} type="range" min="0" max="100" value={x} onChange={e => change(isMobile ? 'mobile_image_x' : 'image_x', Number(e.target.value))}/></label>
                <label>{t('Cadrage vertical', 'التأطير العمودي')} · {y}%<input aria-label={`${title} — ${t('Cadrage vertical', 'التأطير العمودي')}`} type="range" min="0" max="100" value={y} onChange={e => change(isMobile ? 'mobile_image_y' : 'image_y', Number(e.target.value))}/></label>
              </div>
              </section>
            </AdminViewPanel>
          })}
        {textViews.map(textView => <AdminViewPanel key={textView.value} id="landing-editor" value={textView.value} active={view === textView.value}>
        <section className="settings-card landing-text-fields">
          <h3>{textView.title}</h3>
          <p className="muted">{t('Laissez un texte optionnel vide pour le masquer. Les retours à la ligne sont conservés.', 'اترك النص الاختياري فارغاً لإخفائه. يتم الاحتفاظ بفواصل الأسطر.')}</p>
          {textView.fields.map(field => <div className="form-row" key={`${section}-${field.key}`}>{(['fr', 'ar'] as const).map(language => {
            const value = (current as unknown as Record<string, BilingualText>)[field.key][language]
            const props = { value, dir: language === 'ar' ? 'rtl' : 'ltr', required: field.required, maxLength: field.multiline ? 1500 : 120, onChange: (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => changeText(field.key, language, e.target.value) }
            return <label key={language}>{t(field.fr, field.ar)} · {language === 'fr' ? 'FR' : 'العربية'}{field.multiline ? <textarea {...props} rows={3}/> : <input {...props}/>}</label>
          })}</div>)}
          {textView.value === 'content' && <label>{t('Lien du bouton', 'رابط الزر')}<input required maxLength={500} value={current.button_link} onChange={e => change('button_link', e.target.value)} placeholder="/boutique?categorie=chemises"/><small>{t('Un lien de votre boutique : /boutique ou /produit/…', 'رابط داخل متجرك: /boutique أو /produit/…')}</small></label>}
        </section>
        </AdminViewPanel>)}
      </fieldset>
    </form>
    <AdminViewPanel id="landing-editor" value="preview" active={view === 'preview'}>
    <section className="landing-preview-section">
      <div className="landing-preview-toolbar"><h3>{t('Aperçu en direct', 'معاينة مباشرة')}</h3><div role="group" aria-label={t('Format de l’aperçu', 'حجم المعاينة')}><button aria-label={t('Aperçu ordinateur', 'معاينة الحاسوب')} aria-pressed={!mobile} onClick={() => setMobile(false)}><Monitor size={17}/></button><button aria-label={t('Aperçu mobile', 'معاينة الهاتف')} aria-pressed={mobile} onClick={() => setMobile(true)}><Smartphone size={17}/></button></div><label>{t('Langue de l’aperçu', 'لغة المعاينة')}<select value={previewLang} onChange={e => setPreviewLang(e.target.value as Lang)}><option value="fr">Français</option><option value="ar">العربية</option></select></label></div>
      <div className={`landing-preview ${mobile ? 'landing-preview-mobile' : ''}`} dir={previewLang === 'ar' ? 'rtl' : 'ltr'} onClickCapture={e => { if ((e.target as HTMLElement).closest('a')) e.preventDefault() }}>
        <LandingHero content={draft.hero} lang={previewLang} previewMobile={mobile}/>
      </div>
    </section>
    </AdminViewPanel>
    {error && <p className="error-box form-error" role="alert">{error}</p>}
    <div className="landing-publish"><span role="status">{dirty ? t('Modifications non publiées', 'تغييرات غير منشورة') : t('Contenu publié à jour', 'المحتوى المنشور محدث')}</span><button type="button" className="button secondary" disabled={!dirty || busy || Boolean(uploading)} onClick={() => { setDraft(saved); setError('') }}><Undo2 size={16}/>{t('Annuler les modifications', 'إلغاء التغييرات')}</button><button type="submit" form="landing-form" className="button primary" disabled={!dirty || busy || Boolean(uploading)}><Check size={16}/>{busy ? t('Publication…', 'جارٍ النشر…') : t('Publier la page d’accueil', 'نشر الصفحة الرئيسية')}</button></div>
  </div>
}
