import type { Product } from '../src/types'

export const availableStock = (product: Product) => product.available_stock ?? product.stock
