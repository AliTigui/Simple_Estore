import { useSyncExternalStore, type AnchorHTMLAttributes, type MouseEvent } from 'react'
import type { Product } from './types'

const subscribe = (listener: () => void) => {
  window.addEventListener('popstate', listener)
  window.addEventListener('epure:navigate', listener)
  return () => {
    window.removeEventListener('popstate', listener)
    window.removeEventListener('epure:navigate', listener)
  }
}
const snapshot = () => window.location.pathname + window.location.search

export function useLocation() {
  return useSyncExternalStore(subscribe, snapshot)
}

export function navigateTo(href: string, options: { replace?: boolean; scroll?: boolean; from?: string } = {}) {
  const url = new URL(href, window.location.origin)
  if (url.origin !== window.location.origin) return
  const next = url.pathname + url.search + url.hash
  if (next !== window.location.pathname + window.location.search + window.location.hash) {
    window.history[options.replace ? 'replaceState' : 'pushState'](
      options.replace ? window.history.state : { from: options.from || snapshot() }, '', next,
    )
    window.dispatchEvent(new Event('epure:navigate'))
  }
  if (options.scroll !== false) window.scrollTo({ top: 0, behavior: 'instant' })
}

export function isPlainClick(event: MouseEvent<HTMLAnchorElement>) {
  return !event.defaultPrevented && event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey && (!event.currentTarget.target || event.currentTarget.target === '_self')
}

export function StoreLink({ href = '/boutique', onClick, ...props }: AnchorHTMLAttributes<HTMLAnchorElement>) {
  return <a {...props} href={href} onClick={event => {
    onClick?.(event)
    if (isPlainClick(event)) { event.preventDefault(); navigateTo(href) }
  }}/>
}

export function normalizeSearch(value: string) {
  return value.normalize('NFD').replace(/\p{M}/gu, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').toLocaleLowerCase().trim()
}

export function productPath(product: Pick<Product, 'id' | 'name_fr'>) {
  const slug = normalizeSearch(product.name_fr).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
  return `/produit/${product.id}/${slug || 'essentiel'}`
}
