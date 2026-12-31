import React, { useEffect, useState } from 'react'
import { FlatList, Image, KeyboardAvoidingView, Modal, Platform, Pressable, RefreshControl, ScrollView, StatusBar, StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native'
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { randomUUID } from 'expo-crypto'
import type { CartItem, Category, Color, Lang, Order, Product } from '../src/types'
import { formatMoney } from '../shared/market'
import { availableColorStock, availableSizeStock, remainingColorStock, remainingSizeStock, invalidCartItem } from '../shared/inventory'
import { defaultLanding, type LandingContent } from '../shared/landing'
import { brand } from '../shared/brand'
import { defaultProfile, type StoreProfile } from '../shared/profile'

const palette = brand.colors

const API = process.env.EXPO_PUBLIC_API_URL || 'http://localhost:8001/api'
async function request<T>(path: string, body?: unknown, headers: Record<string, string> = {}): Promise<T> {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 30000)
  try {
    const response = await fetch(`${API}${path}`, {
      signal: controller.signal,
      method: body === undefined ? 'GET' : 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    })
    const data = await response.json()
    if (!response.ok) throw new Error(data.detail || Object.values(data).flat().join('\n'))
    // Uploaded photos are relative to the API host, including on physical devices.
    const resolveImages = (value: unknown): void => {
      if (Array.isArray(value)) { value.forEach(resolveImages); return }
      if (value && typeof value === 'object') {
        const record = value as Record<string, unknown>
        for (const key of ['image', 'mobile_image']) {
          if (typeof record[key] === 'string' && record[key].startsWith('/media/')) record[key] = new URL(record[key], API).href
        }
        Object.values(record).forEach(resolveImages)
      }
    }
    resolveImages(data)
    return data
  } finally { clearTimeout(timeout) }
}
const initialCategories = [
  ['all', 'Tout voir', 'الكل'],
]
const statusLabels: Record<string, [string, string]> = {
  pending: ['Confirmée', 'مؤكد'], preparing: ['En préparation', 'قيد التجهيز'],
  shipped: ['En livraison', 'قيد التوصيل'], delivered: ['Livrée', 'تم التسليم'], cancelled: ['Annulée', 'ملغى'],
  returned: ['Retournée', 'مرتجع'],
}

function Action({ title, onPress, disabled = false, secondary = false }: { title: string; onPress: () => void; disabled?: boolean; secondary?: boolean }) {
  return <Pressable accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled} onPress={onPress} style={({ pressed }) => [s.action, secondary && s.actionSecondary, (pressed || disabled) && { opacity: .55 }]}><Text style={[s.actionText, secondary && { color: palette.primary }]}>{title}</Text></Pressable>
}
function Field({ label, rtl, ...props }: TextInputProps & { label: string; rtl?: boolean }) {
  return <View style={s.field}><Text style={[s.label, rtl && s.rtlText]}>{label}</Text><TextInput placeholderTextColor={palette.muted} style={[s.input, rtl && s.rtlText, props.multiline && { height: 90, textAlignVertical: 'top' }]} {...props}/></View>
}

export default function App() {
  return <SafeAreaProvider><Store/></SafeAreaProvider>
}

function Store() {
  const [lang, setLang] = useState<Lang>('fr')
  const [loaded, setLoaded] = useState(false)
  const [products, setProducts] = useState<Product[]>([])
  const [landing, setLanding] = useState<LandingContent>(defaultLanding)
  const [profile, setProfile] = useState<StoreProfile>(defaultProfile)
  const [categories, setCategories] = useState(initialCategories)
  const [cart, setCart] = useState<CartItem[]>([])
  const [favorites, setFavorites] = useState<number[]>([])
  const [screen, setScreen] = useState<'shop' | 'cart' | 'favorites' | 'tracking'>('shop')
  const [refreshing, setRefreshing] = useState(false)
  const [offline, setOffline] = useState(true)
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('all')
  const [filterSize, setFilterSize] = useState('')
  const [filterColor, setFilterColor] = useState('')
  const [priceLimit, setPriceLimit] = useState('')
  const [filterOpen, setFilterOpen] = useState(false)
  const [selected, setSelected] = useState<Product | null>(null)
  const [size, setSize] = useState('')
  const [color, setColor] = useState<Color | null>(null)
  const [checkout, setCheckout] = useState(false)
  const [customer, setCustomer] = useState({ first_name: '', last_name: '', phone: '', address: '' })
  const [reference, setReference] = useState('')
  const [trackingPhone, setTrackingPhone] = useState('')
  const [order, setOrder] = useState<Order | null>(null)
  const [confirmation, setConfirmation] = useState<Order | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const rtl = lang === 'ar'
  const t = (fr: string, ar: string) => rtl ? ar : fr
  const money = (value: string | number) => formatMoney(value, lang)
  const subtotal = cart.reduce((sum, item) => sum + Number(item.product.price) * item.quantity, 0)
  const count = cart.reduce((sum, item) => sum + item.quantity, 0)
  const availableColors = [...new Map(products.flatMap(p => p.colors).map(c => [c.hex, c])).values()]
  const availableSizes = [...new Set(products.flatMap(p => p.sizes))]
  const refresh = async () => {
    setRefreshing(true)
    void request<LandingContent>('/settings/landing/').then(setLanding).catch(() => {})
    void request<StoreProfile>('/settings/profile/').then(setProfile).catch(() => {})
    try {
      const [data, categoryData] = await Promise.all([
        request<Product[]>('/products/'), request<Category[]>('/categories/'),
      ])
      setCategories([initialCategories[0], ...categoryData.map(c => [c.id, c.fr, c.ar])])
      setProducts(data); setOffline(false)
      setCart(current => current.map(item => ({ ...item, product: data.find(p => p.id === item.product.id) || { ...item.product, stock: 0, available_stock: 0 } })))
    } catch { setOffline(true) }
    finally { setRefreshing(false) }
  }
  useEffect(() => {
    AsyncStorage.getItem('epure-native').then(raw => {
      if (!raw) return
      try {
        const saved = JSON.parse(raw)
        setLang(saved.lang === 'ar' ? 'ar' : 'fr')
        if (Array.isArray(saved.cart)) setCart(saved.cart.filter((item: CartItem) => item?.product?.id && item?.color?.hex && item.quantity > 0))
        if (Array.isArray(saved.favorites)) setFavorites(saved.favorites)
      } catch { /* A fresh session is safe when storage is invalid. */ }
    }).catch(() => {}).finally(() => { setLoaded(true); void refresh() })
  }, [])
  useEffect(() => {
    if (loaded) void AsyncStorage.setItem('epure-native', JSON.stringify({ lang, cart, favorites })).catch(() => {})
  }, [lang, cart, favorites, loaded])
  const favorite = (id: number) => setFavorites(current => current.includes(id) ? current.filter(i => i !== id) : [...current, id])
  const open = (product: Product) => {
    const firstColor = product.colors.find(c => availableColorStock(product, c.hex) > 0) || product.colors[0]
    setSelected(product); setColor(firstColor)
    setSize(product.sizes.length === 1 && availableSizeStock(product, firstColor.hex, product.sizes[0]) ? product.sizes[0] : '')
    setError('')
  }
  const add = () => {
    if (!selected || !color) return
    if (!size) { setError(t('Choisissez votre taille.', 'اختر مقاسك.')); return }
    if (cart.some(item => item.product.id === selected.id && item.size === size && item.color.hex === color.hex && item.quantity >= 20)) {
      setError(t('20 pièces maximum par taille et couleur.', 'الحد الأقصى ٢٠ قطعة لكل مقاس ولون.')); return
    }
    if (!remainingSizeStock(selected, color.hex, size, cart)) {
      setError(t('Le stock disponible a été atteint.', 'تم بلوغ الكمية المتوفرة.')); return
    }
    setCart(current => {
      const index = current.findIndex(i => i.product.id === selected.id && i.color.hex === color.hex && i.size === size)
      return index < 0 ? [...current, { product: selected, color, size, quantity: 1 }] : current.map((item, i) => i === index ? { ...item, quantity: item.quantity + 1 } : item)
    })
    setSelected(null); setScreen('cart')
  }
  const placeOrder = async () => {
    if (busy || offline || !cart.length) return
    if (!customer.first_name.trim() || !customer.last_name.trim() || customer.address.trim().length < 10 || !/^\+?[\d\s().-]{9,25}$/.test(customer.phone)) {
      setError(t('Vérifiez votre nom, votre téléphone et votre adresse complète.', 'تحقق من الاسم ورقم الهاتف والعنوان الكامل.')); return
    }
    setBusy(true); setError('')
    try {
      const payload = { ...customer, items: cart.map(item => ({ product_id: item.product.id, size: item.size, color_hex: item.color.hex, quantity: item.quantity })) }
      const serialized = JSON.stringify(payload)
      let attempt: { payload: string; key: string } | null = null
      try { attempt = JSON.parse(await AsyncStorage.getItem('mt-luxe-checkout-attempt') || 'null') } catch { /* Start a new attempt if local data is invalid. */ }
      if (attempt?.payload !== serialized || !attempt.key) attempt = { payload: serialized, key: randomUUID() }
      await AsyncStorage.setItem('mt-luxe-checkout-attempt', JSON.stringify(attempt))
      const data = await request<Order>('/orders/', payload, { 'Idempotency-Key': attempt.key })
      await AsyncStorage.removeItem('mt-luxe-checkout-attempt').catch(() => {})
      setConfirmation(data); setReference(data.reference); setTrackingPhone(customer.phone); setOrder(data)
      setCart([]); setCheckout(false); setCustomer({ first_name: '', last_name: '', phone: '', address: '' }); void refresh()
    } catch (err) {
      const message = err instanceof Error ? err.message : t('Connexion impossible.', 'تعذر الاتصال.')
      const translations: Record<string, string> = {
        'La boutique ne peut pas accepter de nouvelle commande avec ce numéro. Contactez-la pour assistance.': 'لا يستطيع المتجر قبول طلب جديد بهذا الرقم. تواصل مع المتجر للمساعدة.',
        'Stock insuffisant pour la taille et la couleur sélectionnées. Actualisez votre panier.': 'المخزون غير كافٍ للمقاس واللون المحددين. حدّث سلتك.',
      }
      setError(t(message, translations[message] || message))
      void refresh()
    }
    finally { setBusy(false) }
  }
  const track = async () => {
    setBusy(true); setError(''); setOrder(null)
    try { setOrder(await request<Order>('/orders/track/', { reference, phone: trackingPhone })) }
    catch (err) { setError(err instanceof Error ? err.message : t('Commande introuvable.', 'الطلب غير موجود.')) }
    finally { setBusy(false) }
  }
  const orderView = (value: Order) => <View style={s.orderCard}>
    <Text selectable style={s.reference}>{value.reference}</Text>
    <Text style={s.orderStatus}>{t(...statusLabels[value.status])}</Text>
    {!['cancelled', 'returned'].includes(value.status) && ['pending', 'preparing', 'shipped', 'delivered'].map((step, i, steps) => <View key={step} style={[s.row, { marginVertical: 11 }]}><View style={[s.step, i <= steps.indexOf(value.status) && { backgroundColor: palette.accent }]}><Text style={{ color: 'white', fontSize: 10 }}>{i + 1}</Text></View><Text style={s.body}>{t(...statusLabels[step])}</Text></View>)}
    {value.tracking_number ? <Text selectable style={s.body}>{t('Suivi : ', 'التتبع: ')}{value.tracking_number}</Text> : null}
    {value.items.map(item => <View style={[s.row, s.orderItem]} key={item.id}><Image source={{ uri: item.image }} style={s.thumb}/><View style={{ flex: 1 }}><Text style={s.productName}>{item[`name_${lang}`]}</Text><Text style={s.small}>{item.size} / {item.color[`name_${lang}`]} · ×{item.quantity}</Text></View><Text style={s.price}>{money(Number(item.price) * item.quantity)}</Text></View>)}
    <View style={[s.row, s.totalRow]}><Text style={s.label}>{t('Sous-total produits', 'مجموع المنتجات')}</Text><Text style={s.price}>{money(value.subtotal)}</Text></View>
    {value.shipping_confirmed ? <><View style={[s.row, s.totalRow]}><Text style={s.label}>{t('Frais de livraison', 'رسوم التوصيل')}</Text><Text style={s.price}>{money(value.shipping)}</Text></View><View style={[s.row, s.totalRow]}><Text style={s.label}>{t('Total à la livraison', 'المجموع عند الاستلام')}</Text><Text style={s.total}>{money(value.total)}</Text></View></> : <Text style={s.shippingNote}>{t('Frais de livraison à confirmer. Le montant final apparaîtra ici une fois fixé par la boutique.', 'رسوم التوصيل بانتظار التأكيد. سيظهر المبلغ النهائي هنا بعد تحديده من المتجر.')}</Text>}
  </View>
  const shown = products.filter(p =>
    (screen !== 'favorites' || favorites.includes(p.id)) &&
    (screen === 'favorites' || category === 'all' || p.category === category) &&
    `${p.name_fr} ${p.name_ar}`.toLowerCase().includes(search.toLowerCase()) &&
    (!filterSize || p.sizes.includes(filterSize)) && (!filterColor || p.colors.some(c => c.hex === filterColor)) &&
    (!priceLimit || Number(p.price) <= Number(priceLimit)))

  return <SafeAreaView style={[s.root, { direction: rtl ? 'rtl' : 'ltr' }]} edges={['top', 'bottom']}>
    <StatusBar barStyle="dark-content" backgroundColor={palette.background}/>
    <View style={s.header}><Pressable accessibilityRole="button" accessibilityLabel={`${brand.name} — ${t('Accueil', 'الرئيسية')}`} onPress={() => setScreen('shop')} style={s.brandLockup}><Image source={require('../public/brand/mt-luxe-monogram.png')} style={s.brandMark}/><View><Text style={s.logo}>{brand.name}</Text><Text style={s.brandTagline}>{brand.tagline}</Text></View></Pressable><Pressable accessibilityRole="button" accessibilityLabel={t('Passer en arabe', 'التبديل إلى الفرنسية')} onPress={() => setLang(rtl ? 'fr' : 'ar')} style={s.langButton}><Text style={s.label}>{t('FR / العربية', 'عربي / FR')}</Text></Pressable></View>
    {offline && !refreshing && loaded && <Pressable accessibilityRole="button" onPress={refresh} style={s.offline}><Text style={s.small}>{t('Connexion indisponible. Touchez pour réessayer.', 'الاتصال غير متاح. اضغط للمحاولة مجدداً.')}</Text></Pressable>}
    {(screen === 'shop' || screen === 'favorites') && <FlatList
      data={shown}
      keyExtractor={item => String(item.id)}
      numColumns={2}
      contentContainerStyle={s.list}
      columnWrapperStyle={{ gap: 14 }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={palette.primary}/>}
      ListHeaderComponent={<>
        {screen === 'shop' ? <View style={s.hero}><Text style={[s.eyebrow, rtl && s.rtlText]}>{landing.hero.eyebrow[lang]}</Text><Text style={[s.heroTitle, rtl && s.rtlText]}>{[landing.hero.title[lang], landing.hero.highlight[lang]].filter(Boolean).join('\n')}</Text><Text style={[s.body, rtl && s.rtlText]}>{landing.hero.description[lang]}</Text><Image accessibilityLabel={landing.hero.image_alt[lang]} source={{ uri: landing.hero.mobile_image || landing.hero.image }} style={s.heroPhoto}/></View> : <Text style={[s.title, rtl && s.rtlText]}>{t('Vos coups de cœur.', 'قطعك المفضلة.')}</Text>}
        <View style={[s.row, { marginTop: 24, marginBottom: 13 }]}><TextInput style={[s.search, rtl && s.rtlText]} placeholder={t('Trouver mes essentiels…', 'ابحث عن أساسياتك…')} placeholderTextColor={palette.muted} value={search} onChangeText={setSearch}/><Pressable style={s.filterButton} onPress={() => setFilterOpen(!filterOpen)}><Text style={s.label}>{t('Filtres', 'تصفية')}</Text></Pressable></View>
        {filterOpen && <View style={s.filterPanel}><Text style={s.label}>{t('Taille / dimensions', 'المقاس / الأبعاد')}</Text><View style={s.wrap}>{availableSizes.map(value => <Pressable key={value} style={[s.size, value === filterSize && s.selectedSize]} onPress={() => setFilterSize(filterSize === value ? '' : value)}><Text style={[s.sizeText, value === filterSize && { color: 'white' }]}>{value}</Text></Pressable>)}</View><Text style={[s.label, { marginTop: 17 }]}>{t('Couleur', 'اللون')}</Text><View style={s.wrap}>{availableColors.map(c => <Pressable accessibilityLabel={c[`name_${lang}`]} key={c.hex} style={[s.swatch, { backgroundColor: c.hex }, filterColor === c.hex && s.selectedSwatch]} onPress={() => setFilterColor(filterColor === c.hex ? '' : c.hex)}/>)}</View><Field label={t('Prix maximum (DA)', 'السعر الأقصى (د.ج)')} value={priceLimit} onChangeText={setPriceLimit} keyboardType="number-pad"/><Action secondary title={t('Tout effacer', 'مسح الكل')} onPress={() => { setFilterSize(''); setFilterColor(''); setPriceLimit(''); setCategory('all'); setSearch('') }}/></View>}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.categoryRow}>{categories.map(([id, fr, ar]) => <Pressable key={id} onPress={() => setCategory(id)} style={[s.category, category === id && s.activeCategory]}><Text style={[s.categoryText, category === id && { color: 'white' }]}>{t(fr, ar)}</Text></Pressable>)}</ScrollView>
      </>}
      ListEmptyComponent={<Text style={s.empty}>{refreshing || !loaded ? t('Chargement de la collection…', 'جارٍ تحميل المجموعة…') : offline ? t('La collection est momentanément indisponible.', 'المجموعة غير متاحة مؤقتاً.') : !products.length ? t('La collection se prépare.', 'مجموعتنا قيد التحضير.') : screen === 'favorites' ? t('Aucun favori ne correspond à votre recherche.', 'لا توجد مفضلة تطابق بحثك.') : t('Aucun produit ne correspond à vos filtres.', 'لا توجد منتجات تطابق خيارات التصفية.')}</Text>}
      renderItem={({ item }) => <View style={s.productCard}><Pressable accessibilityRole="button" onPress={() => open(item)}><Image source={{ uri: item.image }} style={s.productImage}/><Text style={[s.productName, rtl && s.rtlText]}>{item[`name_${lang}`]}</Text><Text style={[s.small, rtl && s.rtlText]}>{item[`material_${lang}`]}</Text><Text style={[s.price, rtl && s.rtlText]}>{money(item.price)}</Text></Pressable><Pressable accessibilityRole="button" accessibilityLabel={t('Favoris', 'المفضلة')} onPress={() => favorite(item.id)} style={s.heart}><Text style={{ color: favorites.includes(item.id) ? palette.accent : palette.muted, fontSize: 21 }}>{favorites.includes(item.id) ? '♥' : '♡'}</Text></Pressable></View>}
    />}
    {screen === 'cart' && <ScrollView contentContainerStyle={s.page}>
      <Text style={[s.title, rtl && s.rtlText]}>{t('Votre panier', 'سلتك')} ({count})</Text>
      {!cart.length ? <View style={s.emptyWrap}><Text style={s.empty}>{t('De belles pièces vous attendent.', 'قطع جميلة بانتظارك.')}</Text><Action title={t('Explorer la collection', 'اكتشف المجموعة')} onPress={() => setScreen('shop')}/></View> : <>
        <Text style={s.shippingNote}>{t('Livraison en Algérie', 'توصيل في الجزائر')}</Text>
        {cart.map((item, index) => <View key={`${item.product.id}-${item.size}-${item.color.hex}`} style={[s.row, s.cartItem]}><Image source={{ uri: item.product.image }} style={s.cartImage}/><View style={{ flex: 1 }}><Text style={[s.productName, rtl && s.rtlText]}>{item.product[`name_${lang}`]}</Text><Text style={s.small}>{item.size} / {item.color[`name_${lang}`]}</Text><Text style={s.price}>{money(item.product.price)}</Text>
          {invalidCartItem(item, cart) && <Text style={s.error}>{t('Stock ou option indisponible. Ajustez votre panier.', 'المخزون أو الخيار غير متاح. عدّل السلة.')}</Text>}
          <View style={[s.row, { marginTop: 13 }]}><Pressable accessibilityLabel={t('Diminuer', 'تقليل')} style={s.qtyButton} disabled={item.quantity <= 1} onPress={() => setCart(c => c.map((row, i) => i === index ? { ...row, quantity: row.quantity - 1 } : row))}><Text>−</Text></Pressable><Text style={s.label}>{item.quantity}</Text><Pressable accessibilityLabel={t('Augmenter', 'زيادة')} style={s.qtyButton} disabled={item.quantity >= 20 || !remainingSizeStock(item.product, item.color.hex, item.size, cart)} onPress={() => setCart(c => c.map((row, i) => i === index ? { ...row, quantity: row.quantity + 1 } : row))}><Text>+</Text></Pressable><Pressable onPress={() => setCart(c => c.filter((_, i) => i !== index))} style={{ marginStart: 'auto' }}><Text style={s.remove}>{t('Retirer', 'حذف')}</Text></Pressable></View></View></View>)}
        <View style={[s.row, s.totalRow]}><Text style={s.label}>{t('Sous-total produits', 'مجموع المنتجات')}</Text><Text style={s.total}>{money(subtotal)}</Text></View>
        <Text style={s.small}>{t('Hors livraison. Les frais et le montant final seront affichés dans le suivi après confirmation par la boutique.', 'بدون رسوم التوصيل. ستظهر الرسوم والمبلغ النهائي في تتبع الطلب بعد تحديدها من المتجر.')}</Text>
        <Action disabled={offline || refreshing || cart.some(item => invalidCartItem(item, cart))} title={t('Passer ma commande', 'إتمام الطلب')} onPress={() => { setCheckout(true); setError('') }}/>
        <Text style={s.hint}>{t('Paiement à la livraison · Aucun compte nécessaire', 'الدفع عند الاستلام · دون إنشاء حساب')}</Text>
      </>}
    </ScrollView>}
    {screen === 'tracking' && <ScrollView contentContainerStyle={s.page} keyboardShouldPersistTaps="handled"><Text style={[s.title, rtl && s.rtlText]}>{t('Suivre votre commande.', 'تتبع طلبك.')}</Text><Text style={[s.body, { marginVertical: 16 }, rtl && s.rtlText]}>{t('Votre référence et votre téléphone suffisent.', 'كل ما تحتاجه هو رقم الطلب ورقم الهاتف.')}</Text><Field label={t('Référence', 'رقم الطلب')} value={reference} onChangeText={setReference} autoCapitalize="characters" maxLength={20}/><Field label={t('Téléphone', 'الهاتف')} value={trackingPhone} onChangeText={setTrackingPhone} keyboardType="phone-pad" maxLength={25}/>{error ? <Text style={s.error}>{error}</Text> : null}<Action title={busy ? '…' : t('Suivre ma commande', 'تتبع طلبي')} disabled={busy || !reference || !trackingPhone} onPress={track}/>{order && orderView(order)}</ScrollView>}
    <View style={s.tabBar}>{([['shop', 'Collection', 'المجموعة', '⌂'], ['favorites', 'Favoris', 'المفضلة', '♡'], ['cart', `Panier (${count})`, `السلة (${count})`, '▢'], ['tracking', 'Suivi', 'التتبع', '↗']] as const).map(([id, fr, ar, icon]) => <Pressable accessibilityRole="tab" accessibilityState={{ selected: screen === id }} key={id} onPress={() => { setScreen(id); setError('') }} style={s.tab}><Text style={[s.tabIcon, screen === id && s.tabActive]}>{icon}</Text><Text style={[s.tabText, screen === id && s.tabActive]}>{t(fr, ar)}</Text></Pressable>)}</View>
    <Modal visible={Boolean(selected)} animationType="slide" onRequestClose={() => setSelected(null)}>
      <SafeAreaView style={[s.root, { direction: rtl ? 'rtl' : 'ltr' }]}><View style={s.modalHeader}><Text style={s.label}>{brand.name} — {brand.tagline}</Text><Pressable accessibilityLabel={t('Fermer', 'إغلاق')} onPress={() => setSelected(null)}><Text style={s.close}>×</Text></Pressable></View>{selected && <><ScrollView contentContainerStyle={{ paddingBottom: 25 }}><Image source={{ uri: selected.image }} style={s.detailImage}/><View style={s.page}><Text style={[s.title, rtl && s.rtlText]}>{selected[`name_${lang}`]}</Text><Text style={[s.total, { marginVertical: 14 }]}>{money(selected.price)}</Text><Text style={[s.body, rtl && s.rtlText]}>{selected[`description_${lang}`]}</Text><Text style={[s.label, { marginTop: 24 }]}>{t('Couleur', 'اللون')} — {color?.[`name_${lang}`]}</Text>
        <View style={s.wrap}>{selected.colors.map(c => {
          const soldOut = !availableColorStock(selected, c.hex)
          return <Pressable key={c.hex} accessibilityRole="button" disabled={soldOut} accessibilityState={{ disabled: soldOut, selected: color?.hex === c.hex }} accessibilityLabel={`${c[`name_${lang}`]}${soldOut ? t(' — Épuisé', ' — نفدت الكمية') : ''}`} style={[s.swatch, { backgroundColor: c.hex, opacity: soldOut ? .35 : 1 }, color?.hex === c.hex && s.selectedSwatch]} onPress={() => { setColor(c); if (!availableSizeStock(selected, c.hex, size)) setSize(''); setError('') }}>{soldOut && <Text style={s.soldOutColor}>×</Text>}</Pressable>
        })}</View>
        <Text style={[s.label, { marginTop: 24 }]}>{selected.size_type === 'dimensions' ? t('Dimensions', 'الأبعاد') : t('Taille', 'المقاس')}</Text><View style={s.wrap}>{selected.sizes.map(value => {
          const soldOut = !color || !availableSizeStock(selected, color.hex, value)
          return <Pressable key={value} accessibilityRole="button" disabled={soldOut} accessibilityState={{ disabled: soldOut, selected: size === value && !soldOut }} accessibilityLabel={`${value}${soldOut ? t(' — Épuisé', ' — نفدت الكمية') : ''}`} style={[s.size, size === value && !soldOut && s.selectedSize, soldOut && { backgroundColor: palette.surface, borderStyle: 'dashed' }]} onPress={() => { setSize(value); setError('') }}><Text style={[s.sizeText, size === value && !soldOut && { color: 'white' }, soldOut && { textDecorationLine: 'line-through', color: palette.muted }]}>{value}</Text>{soldOut && <Text style={s.small}>{t('Épuisé', 'نفدت الكمية')}</Text>}</Pressable>
        })}</View>
        <Text style={[s.small, { marginTop: 20 }, rtl && s.rtlText]}>{t('Paiement à la réception. Frais et délai confirmés par la boutique.', 'الدفع عند الاستلام. يؤكد المتجر الرسوم وموعد التوصيل.')}</Text>
        {profile.delivery[lang] ? <Text style={[s.body, rtl && s.rtlText]}>{profile.delivery[lang]}</Text> : null}
        {profile.returns[lang] ? <><Text style={[s.label, { marginTop: 20 }]}>{t('Retours & échanges', 'الإرجاع والاستبدال')}</Text><Text style={[s.body, rtl && s.rtlText]}>{profile.returns[lang]}</Text></> : null}
        {error ? <Text style={s.error}>{error}</Text> : null}</View></ScrollView><View style={s.sticky}><Action title={color && availableColorStock(selected, color.hex) ? t('Ajouter au panier', 'أضف إلى السلة') : t('Épuisé', 'نفدت الكمية')} disabled={!color || !(size ? remainingSizeStock(selected, color.hex, size, cart) : remainingColorStock(selected, color.hex, cart))} onPress={add}/></View></>}</SafeAreaView>
    </Modal>
    <Modal visible={checkout} animationType="slide" onRequestClose={() => { if (!busy) setCheckout(false) }}>
      <SafeAreaView style={[s.root, { direction: rtl ? 'rtl' : 'ltr' }]}><View style={s.modalHeader}><Text style={s.label}>{t('La dernière étape.', 'الخطوة الأخيرة.')}</Text><Pressable disabled={busy} onPress={() => setCheckout(false)} accessibilityLabel={t('Fermer', 'إغلاق')}><Text style={s.close}>×</Text></Pressable></View><KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}><ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.page}><Text style={[s.title, { marginBottom: 25 }, rtl && s.rtlText]}>{t('Vos coordonnées.', 'معلوماتك.')}</Text><Field rtl={rtl} label={t('Prénom', 'الاسم الأول')} autoComplete="given-name" value={customer.first_name} maxLength={80} onChangeText={v => setCustomer(c => ({ ...c, first_name: v }))}/><Field rtl={rtl} label={t('Nom', 'اسم العائلة')} autoComplete="family-name" value={customer.last_name} maxLength={80} onChangeText={v => setCustomer(c => ({ ...c, last_name: v }))}/><Field label={t('Téléphone', 'الهاتف')} keyboardType="phone-pad" autoComplete="tel" maxLength={25} value={customer.phone} onChangeText={v => setCustomer(c => ({ ...c, phone: v }))}/><Field rtl={rtl} label={t('Adresse complète, ville et code postal', 'العنوان الكامل والمدينة والرمز البريدي')} autoComplete="street-address" multiline maxLength={500} value={customer.address} onChangeText={v => setCustomer(c => ({ ...c, address: v }))}/><View style={s.payment}><Text style={s.label}>{t('Paiement à la livraison', 'الدفع عند الاستلام')}</Text><Text style={[s.small, { marginTop: 8 }]}>{t('Réglez en espèces à la réception.', 'ادفع نقداً عند الاستلام.')}</Text></View><View style={[s.row, s.totalRow]}><Text style={s.label}>{t('Sous-total produits', 'مجموع المنتجات')}</Text><Text style={s.total}>{money(subtotal)}</Text></View><Text style={s.small}>{t('Hors livraison. Consultez le suivi après confirmation des frais par la boutique pour connaître le montant final.', 'بدون رسوم التوصيل. راجع تتبع الطلب بعد تحديد الرسوم من المتجر لمعرفة المبلغ النهائي.')}</Text>{error ? <Text style={s.error}>{error}</Text> : null}<Action title={busy ? t('Confirmation…', 'جارٍ التأكيد…') : t('Confirmer ma commande', 'تأكيد الطلب')} disabled={busy} onPress={placeOrder}/></ScrollView></KeyboardAvoidingView></SafeAreaView>
    </Modal>
    <Modal visible={Boolean(confirmation)} animationType="slide" onRequestClose={() => setConfirmation(null)}>
      <SafeAreaView style={[s.root, { direction: rtl ? 'rtl' : 'ltr' }]}><ScrollView contentContainerStyle={s.page}><Text style={s.confirmCheck}>✓</Text><Text style={[s.title, { textAlign: 'center' }]}>{t('Votre commande est confirmée.', 'تم تأكيد طلبك.')}</Text><Text style={[s.body, { textAlign: 'center', marginTop: 16 }]}>{t('Conservez votre référence pour suivre votre colis.', 'احتفظ برقم الطلب لتتبع شحنتك.')}</Text>{confirmation && orderView(confirmation)}<Action title={t('Continuer à explorer', 'متابعة التسوق')} onPress={() => { setConfirmation(null); setScreen('shop') }}/></ScrollView></SafeAreaView>
    </Modal>
  </SafeAreaView>
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: palette.background },
  rtlText: { textAlign: 'right', writingDirection: 'rtl' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingVertical: 18, borderBottomWidth: 1, borderColor: palette.border },
  brandLockup: { flexDirection: 'row', alignItems: 'center', gap: 8, direction: 'ltr' },
  brandMark: { width: 45, height: 36, resizeMode: 'contain' },
  brandTagline: { fontSize: 6, letterSpacing: 1.4, textAlign: 'center', color: palette.primary },
  logo: { fontSize: 24, fontFamily: Platform.OS === 'ios' ? 'Georgia' : 'serif', color: palette.primary, letterSpacing: 2, writingDirection: 'ltr' },
  langButton: { padding: 9 },
  label: { fontSize: 12, fontWeight: '500', color: palette.primary },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  page: { padding: 23, paddingBottom: 35 },
  list: { paddingHorizontal: 20, paddingBottom: 30 },
  hero: { backgroundColor: palette.surface, paddingTop: 26, marginTop: 17 },
  eyebrow: { fontSize: 8, letterSpacing: 1.8, color: palette.accent, marginHorizontal: 26, marginBottom: 18 },
  heroTitle: { fontSize: 43, lineHeight: 50, letterSpacing: -1.9, fontWeight: '500', color: palette.primary, marginHorizontal: 25, marginBottom: 16 },
  body: { fontSize: 12, color: palette.muted, lineHeight: 22 },
  heroPhoto: { width: '100%', height: 240, marginTop: 24 },
  search: { flex: 1, borderWidth: 1, borderColor: palette.border, borderRadius: 3, padding: 13, fontSize: 11, color: palette.ink },
  filterButton: { padding: 12, backgroundColor: palette.surface, borderRadius: 3 },
  filterPanel: { backgroundColor: palette.surface, padding: 18, marginBottom: 10 },
  categoryRow: { gap: 8, paddingBottom: 24, paddingTop: 5 },
  category: { paddingHorizontal: 16, paddingVertical: 11, borderWidth: 1, borderColor: palette.border, borderRadius: 3 },
  activeCategory: { backgroundColor: palette.primary, borderColor: palette.primary },
  categoryText: { fontSize: 10, color: palette.muted },
  productCard: { flex: 1, maxWidth: '48%', marginBottom: 25, position: 'relative' },
  productImage: { width: '100%', aspectRatio: .77, backgroundColor: palette.surface, borderRadius: 3 },
  productName: { fontSize: 12, fontWeight: '500', color: palette.ink, marginTop: 11 },
  small: { fontSize: 10, color: palette.muted, lineHeight: 17, marginTop: 5 },
  price: { fontSize: 12, fontWeight: '600', color: palette.primary, marginTop: 9 },
  heart: { position: 'absolute', top: 8, end: 8, width: 29, height: 29, borderRadius: 20, backgroundColor: '#fdf9fce8', alignItems: 'center', justifyContent: 'center' },
  tabBar: { flexDirection: 'row', borderTopWidth: 1, borderColor: palette.border, backgroundColor: palette.background, paddingTop: 10, paddingBottom: 8 },
  tab: { flex: 1, alignItems: 'center', paddingVertical: 3, gap: 6 },
  tabIcon: { fontSize: 24, color: palette.muted, lineHeight: 27 },
  tabText: { fontSize: 9, color: palette.muted },
  tabActive: { color: palette.accent, fontWeight: '600' },
  title: { fontSize: 26, fontWeight: '500', letterSpacing: -.8, color: palette.primary },
  empty: { paddingVertical: 45, fontSize: 13, lineHeight: 23, color: palette.muted, textAlign: 'center' },
  emptyWrap: { marginTop: 25 },
  action: { backgroundColor: palette.primary, paddingVertical: 17, paddingHorizontal: 23, borderRadius: 3, alignItems: 'center' },
  actionSecondary: { backgroundColor: palette.surface, borderWidth: 1, borderColor: palette.border },
  actionText: { color: 'white', fontSize: 12, fontWeight: '500' },
  shippingNote: { padding: 17, backgroundColor: palette.surface, fontSize: 11, lineHeight: 20, color: palette.muted, marginTop: 24, borderRadius: 3 },
  cartItem: { paddingVertical: 22, borderBottomWidth: 1, borderColor: palette.border, alignItems: 'flex-start' },
  cartImage: { width: 85, height: 120, borderRadius: 2 },
  qtyButton: { width: 29, height: 29, borderWidth: 1, borderColor: palette.border, alignItems: 'center', justifyContent: 'center' },
  remove: { fontSize: 10, color: palette.muted },
  totalRow: { justifyContent: 'space-between', marginVertical: 20 },
  total: { fontSize: 21, fontWeight: '500', color: palette.primary },
  hint: { fontSize: 9, textAlign: 'center', color: palette.muted, marginTop: 15 },
  field: { gap: 9, marginBottom: 20 },
  input: { borderWidth: 1, borderColor: palette.border, borderRadius: 3, padding: 14, fontSize: 13, color: palette.ink, backgroundColor: '#fffcfe' },
  modalHeader: { padding: 18, paddingHorizontal: 23, borderBottomWidth: 1, borderColor: palette.border, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  close: { fontSize: 28, color: palette.accent, paddingHorizontal: 5 },
  detailImage: { width: '100%', height: 350 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 13 },
  swatch: { width: 29, height: 29, borderRadius: 15, borderWidth: 1, borderColor: '#00000010' },
  selectedSwatch: { borderColor: palette.accent, borderWidth: 3 },
  size: { minWidth: 44, minHeight: 40, maxWidth: '100%', paddingHorizontal: 12, paddingVertical: 10, borderWidth: 1, borderColor: palette.border, alignItems: 'center', justifyContent: 'center', borderRadius: 2 },
  soldOutColor: { textAlign: 'center', fontSize: 23, lineHeight: 26, color: palette.primary },
  selectedSize: { backgroundColor: palette.primary, borderColor: palette.primary },
  sizeText: { fontSize: 11, color: palette.muted },
  sticky: { paddingHorizontal: 22, paddingVertical: 14, borderTopWidth: 1, borderColor: palette.border, backgroundColor: palette.background },
  error: { fontSize: 12, lineHeight: 21, color: '#b3684c', paddingVertical: 15 },
  payment: { backgroundColor: palette.surface, borderWidth: 1, borderColor: palette.border, borderRadius: 3, padding: 20 },
  confirmCheck: { fontSize: 45, color: palette.accent, textAlign: 'center', marginVertical: 25 },
  orderCard: { marginVertical: 25, padding: 21, backgroundColor: palette.surface, borderRadius: 4 },
  reference: { fontSize: 16, fontWeight: '600', letterSpacing: .7, color: palette.primary, textAlign: 'center' },
  orderStatus: { fontSize: 11, color: palette.muted, marginVertical: 15, textAlign: 'center' },
  step: { width: 25, height: 25, borderRadius: 13, backgroundColor: '#cbb5ce', alignItems: 'center', justifyContent: 'center' },
  orderItem: { borderTopWidth: 1, borderColor: palette.border, marginTop: 12, paddingTop: 12 },
  thumb: { width: 40, height: 53, borderRadius: 2 },
  offline: { backgroundColor: '#f5eedf', paddingVertical: 8, paddingHorizontal: 15, alignItems: 'center' },
})
