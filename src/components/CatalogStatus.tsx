import { useStore } from '../store'

export function CatalogStatus() {
  const { loading, online, products, refreshProducts, t } = useStore()
  if (loading && !products.length) return <div className="catalog-status" role="status">{t('Chargement de la collection…', 'جارٍ تحميل المجموعة…')}</div>
  if (!online && !loading) return <div className="catalog-status" role="status"><p>{t('La collection est momentanément indisponible. Vérifiez votre connexion puis réessayez.', 'المجموعة غير متاحة مؤقتاً. تحقق من اتصالك وحاول مجدداً.')}</p><button className="button outline" onClick={() => void refreshProducts()}>{t('Réessayer', 'إعادة المحاولة')}</button></div>
  if (online && !products.length) return <div className="catalog-status"><h3>{t('La collection se prépare.', 'مجموعتنا قيد التحضير.')}</h3><p>{t('Nos produits seront disponibles ici prochainement.', 'ستتوفر منتجاتنا هنا قريباً.')}</p></div>
  return null
}
