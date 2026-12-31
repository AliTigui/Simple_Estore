export type Lang = 'fr' | 'ar'
export type Category = { id: string; fr: string; ar: string }
export type Color = {
  name_fr: string; name_ar: string; hex: string; stock?: number; reserved?: number; available_stock?: number
  size_stock?: Record<string, number>; size_reserved?: Record<string, number>; size_available_stock?: Record<string, number>
}
export type Product = {
  id: number
  name_fr: string
  name_ar: string
  description_fr: string
  description_ar: string
  category: string
  gender: string
  price: number | string
  old_price: number | string | null
  image: string
  colors: Color[]
  sizes: string[]
  size_type?: 'standard' | 'dimensions'
  stock_by_color?: boolean
  stock_by_size?: boolean
  stock: number
  reserved?: number
  available_stock?: number
  badge: string
  material_fr: string
  material_ar: string
}
export type CartItem = { product: Product; size: string; color: Color; quantity: number }
export type OrderStatus = 'pending' | 'preparing' | 'shipped' | 'delivered' | 'cancelled' | 'returned'
export type IncidentReason = '' | 'refused' | 'unreachable' | 'customer_cancelled' | 'damaged' | 'wrong_item' | 'other'
export type CustomerReview = 'normal' | 'good' | 'watch' | 'blocked'
export type Customer = {
  id: number; phone: string; first_name: string; last_name: string
  review_status: CustomerReview; notes: string; created_at: string; updated_at: string
  total_orders: number; delivered_orders: number; returned_orders: number
  cancelled_orders: number; active_orders: number; refused_orders: number; last_order_at: string | null
}
export type CustomerActivity = {
  id: number; previous_status: CustomerReview; review_status: CustomerReview
  notes: string; actor_name: string; created_at: string
}
export type CustomerDetail = Customer & { activities: CustomerActivity[] }
export type PageResult<T> = { count: number; next: string | null; previous: string | null; results: T[] }
export type Order = {
  currency: 'DZD'
  id?: number
  reference: string
  first_name: string
  last_name?: string
  phone?: string
  address?: string
  status: OrderStatus
  subtotal: string
  shipping: string
  shipping_confirmed: boolean
  total: string
  tracking_number: string
  incident_reason?: IncidentReason
  staff_note?: string
  created_at: string
  items: { id: number; name_fr: string; name_ar: string; image: string; size: string; color: Color; quantity: number; price: string }[]
}
