import type { CustomerReview, IncidentReason } from './types'

export const customerReviews: Record<CustomerReview, [string, string]> = {
  normal: ['À évaluer', 'بحاجة إلى تقييم'],
  good: ['Bon historique', 'سجل جيد'],
  watch: ['À surveiller', 'للمتابعة'],
  blocked: ['Bloqué', 'محظور'],
}

export const incidentReasons: Record<IncidentReason, [string, string]> = {
  '': ['Aucun motif renseigné', 'لم يُحدد سبب'],
  refused: ['Colis refusé', 'رفض استلام الطرد'],
  unreachable: ['Client injoignable', 'تعذر التواصل مع العميل'],
  customer_cancelled: ['Annulation demandée', 'طلب إلغاء'],
  damaged: ['Article endommagé', 'منتج تالف'],
  wrong_item: ['Article incorrect', 'منتج غير مطابق'],
  other: ['Autre', 'سبب آخر'],
}
