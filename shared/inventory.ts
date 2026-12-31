import type { CartItem, Product } from '../src/types'

export const availableStock = (product: Product) => product.available_stock ?? product.stock

export function availableColorStock(product: Product, hex: string) {
  const color = product.colors.find(c => c.hex.toLowerCase() === hex.toLowerCase())
  if (!color) return 0
  return Math.max(0, Math.min(availableStock(product), product.stock_by_color
    ? color.available_stock ?? (color.stock ?? 0) - (color.reserved ?? 0)
    : availableStock(product)))
}

export function remainingColorStock(product: Product, hex: string, cart: CartItem[]) {
  const lines = cart.filter(item => item.product.id === product.id)
  const total = lines.reduce((sum, item) => sum + item.quantity, 0)
  const colorTotal = lines.filter(item => item.color.hex.toLowerCase() === hex.toLowerCase()).reduce((sum, item) => sum + item.quantity, 0)
  return Math.max(0, Math.min(availableStock(product) - total, availableColorStock(product, hex) - colorTotal))
}

export function availableSizeStock(product: Product, hex: string, size: string) {
  if (!product.sizes.includes(size)) return 0
  const color = product.colors.find(c => c.hex.toLowerCase() === hex.toLowerCase())
  return Math.max(0, Math.min(availableColorStock(product, hex), product.stock_by_size
    ? color?.size_available_stock?.[size] ?? (color?.size_stock?.[size] ?? 0) - (color?.size_reserved?.[size] ?? 0)
    : availableColorStock(product, hex)))
}

export function remainingSizeStock(product: Product, hex: string, size: string, cart: CartItem[]) {
  const quantity = cart.filter(item => item.product.id === product.id && item.size === size && item.color.hex.toLowerCase() === hex.toLowerCase())
    .reduce((sum, item) => sum + item.quantity, 0)
  return Math.max(0, Math.min(remainingColorStock(product, hex, cart), availableSizeStock(product, hex, size) - quantity))
}

export function invalidCartItem(item: CartItem, cart: CartItem[]) {
  const lines = cart.filter(line => line.product.id === item.product.id)
  return !item.product.sizes.includes(item.size)
    || lines.reduce((sum, line) => sum + line.quantity, 0) > availableStock(item.product)
    || lines.filter(line => line.color.hex.toLowerCase() === item.color.hex.toLowerCase()).reduce((sum, line) => sum + line.quantity, 0) > availableColorStock(item.product, item.color.hex)
    || lines.filter(line => line.size === item.size && line.color.hex.toLowerCase() === item.color.hex.toLowerCase()).reduce((sum, line) => sum + line.quantity, 0) > availableSizeStock(item.product, item.color.hex, item.size)
}
