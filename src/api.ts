let csrfToken = ''
const base = import.meta.env.VITE_API_URL || '/api'

export async function api<T>(path: string, options: RequestInit = {}): Promise<T> {
  const arabic = document.documentElement.lang === 'ar'
  const response = await fetch(`${base}${path}`, {
    ...options,
    signal: options.signal || AbortSignal.timeout(30000),
    credentials: 'include',
    headers: { ...(options.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }), ...(csrfToken ? { 'X-CSRFToken': csrfToken } : {}), ...options.headers },
  }).catch(() => { throw new Error(arabic ? 'تعذر الاتصال بالخادم. تحقق من الاتصال وحاول مجدداً.' : 'Connexion au serveur impossible. Vérifiez votre connexion et réessayez.') })
  if (response.status === 204) return undefined as T
  const data = await response.json().catch(() => { throw new Error(arabic ? 'الخدمة غير متاحة مؤقتاً. حاول مجدداً.' : 'Service momentanément indisponible. Veuillez réessayer.') })
  if (!response.ok) {
    const message = data.detail || Object.entries(data).map(([key, value]) => `${key}: ${Array.isArray(value) ? value.join(' ') : JSON.stringify(value)}`).join('\n')
    const translated: Record<string, string> = {
      'Identifiants incorrects.': 'اسم المستخدم أو كلمة المرور غير صحيحة.',
      'Aucune commande trouvée. Vérifiez votre référence et votre téléphone.': 'لم يتم العثور على الطلب. تحقق من رقم الطلب ورقم الهاتف.',
      "Un article est indisponible ou son stock est insuffisant. Actualisez votre panier.": 'إحدى القطع غير متوفرة أو مخزونها غير كافٍ. يرجى تحديث السلة.',
      "La taille ou la couleur sélectionnée n'est plus disponible.": 'المقاس أو اللون المحدد لم يعد متوفراً.',
      "Cette transition de statut n'est pas autorisée.": 'لا يمكن تغيير حالة الطلب بهذه الطريقة.',
      'Stock insuffisant. Veuillez réessayer.': 'المخزون غير كافٍ. يرجى المحاولة مجدداً.',
      'Stock insuffisant pour la taille et la couleur sélectionnées. Actualisez votre panier.': 'المخزون غير كافٍ للمقاس واللون المحددين. حدّث سلتك.',
      'La boutique ne peut pas accepter de nouvelle commande avec ce numéro. Contactez-la pour assistance.': 'لا يستطيع المتجر قبول طلب جديد بهذا الرقم. تواصل مع المتجر للمساعدة.',
    }
    throw new Error(arabic ? (translated[message] || (response.status === 403 ? 'يرجى تسجيل الدخول للمتابعة.' : response.status === 429 ? 'طلبات كثيرة. يرجى الانتظار قليلاً ثم المحاولة مجدداً.' : 'تعذر إتمام العملية. تحقق من المعلومات المدخلة وحاول مجدداً.')) : response.status === 429 ? 'Trop de demandes. Veuillez patienter avant de réessayer.' : message || `Erreur ${response.status}`)
  }
  if (data.csrfToken) csrfToken = data.csrfToken
  return data as T
}
export const json = (method: string, data: unknown): RequestInit => ({ method, body: JSON.stringify(data) })
