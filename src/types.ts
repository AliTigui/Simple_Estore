export type Lang = 'fr' | 'ar'
export type Category = { id: string; fr: string; ar: string }
export type Color = { name_fr: string; name_ar: string; hex: string; stock?: number; reserved?: number; available_stock?: number }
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
  stock: number
  reserved?: number
  available_stock?: number
  badge: string
  material_fr: string
  material_ar: string
}
export type CartItem = { product: Product; size: string; color: Color; quantity: number }
export type OrderStatus = 'pending' | 'preparing' | 'shipped' | 'delivered' | 'cancelled' | 'returned'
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
  created_at: string
  items: { id: number; name_fr: string; name_ar: string; image: string; size: string; color: Color; quantity: number; price: string }[]
}
