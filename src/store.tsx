import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import catalog from '../shared/catalog.json'
import { api } from './api'
import type { CartItem, Category, Color, Lang, Product } from './types'
import { formatMoney } from '../shared/market'
import { availableStock } from '../shared/inventory'
import { defaultLanding, type LandingContent } from '../shared/landing'

function readStored<T>(key: string, fallback: T): T {
  try { return JSON.parse(localStorage.getItem(key) || 'null') ?? fallback } catch { return fallback }
}
function persist(key: string, value: unknown) {
  try { localStorage.setItem(key, JSON.stringify(value)) } catch { /* Storage can be disabled by the browser. */ }
}
const useStoreState = () => {
  const [lang, setLang] = useState<Lang>(() => readStored<Lang>('epure-lang', 'fr') === 'ar' ? 'ar' : 'fr')
  const [products, setProducts] = useState<Product[]>(catalog)
  const [categories, setCategories] = useState<Category[]>(initialCategories)
  const [shippingFee, setShippingFee] = useState(0)
  const [landing, setLanding] = useState<LandingContent>(defaultLanding)
  const [landingReady, setLandingReady] = useState(false)
  const refreshLanding = useCallback(async () => {
    const data = await api<LandingContent>('/settings/landing/')
    setLanding(data)
    setLandingReady(true)
    return data
  }, [])
  const [online, setOnline] = useState(false)
  const [loading, setLoading] = useState(true)
  const [authenticated, setAuthenticated] = useState(false)
  const [cart, setCart] = useState<CartItem[]>(() => {
    const saved = readStored<CartItem[]>('epure-cart', [])
    return Array.isArray(saved) ? saved.filter(item => item?.product?.id && item?.color?.hex && item.quantity > 0 && item.size).slice(0, 50) : []
  })
  const [favorites, setFavorites] = useState<number[]>(() => {
    const saved = readStored<number[]>('epure-favorites', [])
    return Array.isArray(saved) ? saved.filter(id => typeof id === 'number') : []
  })
  const [toast, setToast] = useState('')
  const t = (fr: string, ar: string) => lang === 'fr' ? fr : ar
  const money = (amount: number | string) => formatMoney(amount, lang)
  const refreshProducts = useCallback(async () => {
    try {
      const [data, categoryData, delivery] = await Promise.all([
        api<Product[]>('/products/'), api<Category[]>('/categories/'),
        api<{ shipping_fee: string }>('/settings/delivery/'),
      ])
      setProducts(data)
      setCategories([initialCategories[0], ...categoryData])
      setShippingFee(Number(delivery.shipping_fee))
      setOnline(true)
      setCart(current => current.map(item => ({ ...item, product: data.find(p => p.id === item.product.id) || { ...item.product, stock: 0, available_stock: 0 } })))
    } catch { setOnline(false) }
    finally { setLoading(false) }
  }, [])
  useEffect(() => {
    void refreshProducts()
    void refreshLanding().catch(() => {})
    api<{ authenticated: boolean }>('/auth/session/').then(data => setAuthenticated(data.authenticated)).catch(() => {})
  }, [refreshProducts, refreshLanding])
  useEffect(() => {
    document.documentElement.lang = lang
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr'
    persist('epure-lang', lang)
  }, [lang])
  useEffect(() => persist('epure-cart', cart), [cart])
  useEffect(() => persist('epure-favorites', favorites), [favorites])
  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(''), 3400)
    return () => window.clearTimeout(timer)
  }, [toast])
  const addToCart = (product: Product, size: string, color: Color, quantity = 1) => {
    const existing = cart.find(item => item.product.id === product.id && item.size === size && item.color.hex === color.hex)
    if ((existing?.quantity || 0) + quantity > 20) {
      setToast(t('20 pièces maximum par taille et couleur.', 'الحد الأقصى ٢٠ قطعة لكل مقاس ولون.'))
      return false
    }
    const reserved = cart.filter(item => item.product.id === product.id).reduce((sum, item) => sum + item.quantity, 0)
    if (reserved + quantity > availableStock(product)) {
      setToast(t('Le stock disponible a été atteint.', 'تم بلوغ الكمية المتوفرة.'))
      return false
    }
    setCart(current => {
      const index = current.findIndex(item => item.product.id === product.id && item.size === size && item.color.hex === color.hex)
      return index === -1 ? [...current, { product, size, color, quantity }] : current.map((item, i) => i === index ? { ...item, quantity: item.quantity + quantity } : item)
    })
    setToast(t('Une belle pièce ajoutée à votre panier.', 'تمت إضافة القطعة إلى سلتك.'))
    return true
  }
  const toggleFavorite = (id: number) => setFavorites(current => current.includes(id) ? current.filter(item => item !== id) : [...current, id])
  const count = cart.reduce((sum, item) => sum + item.quantity, 0)
  const subtotal = cart.reduce((sum, item) => sum + Number(item.product.price) * item.quantity, 0)
  return { lang, setLang, t, money, products, categories, shippingFee, landing, setLanding, landingReady, refreshLanding, refreshProducts, online, loading, authenticated, setAuthenticated, cart, setCart, addToCart, count, subtotal, favorites, toggleFavorite, toast, setToast }
}
const StoreContext = createContext<ReturnType<typeof useStoreState> | null>(null)
export function StoreProvider({ children }: { children: ReactNode }) {
  const store = useStoreState()
  return <StoreContext.Provider value={store}>{children}</StoreContext.Provider>
}
export function useStore() {
  const store = useContext(StoreContext)
  if (!store) throw new Error('StoreProvider is required')
  return store
}
const initialCategories = [
  { id: 'all', fr: 'Tout voir', ar: 'عرض الكل' },
  { id: 'tshirts', fr: 'T-shirts', ar: 'تيشيرتات' },
  { id: 'chemises', fr: 'Chemises', ar: 'قمصان' },
  { id: 'pantalons', fr: 'Pantalons', ar: 'بناطيل' },
  { id: 'mailles', fr: 'Mailles', ar: 'كنزات' },
]
export const statuses = {
  pending: ['Confirmée', 'مؤكد'],
  preparing: ['En préparation', 'قيد التجهيز'],
  shipped: ['En livraison', 'قيد التوصيل'],
  delivered: ['Livrée', 'تم التسليم'],
  cancelled: ['Annulée', 'ملغى'],
  returned: ['Retournée', 'مرتجع'],
}
