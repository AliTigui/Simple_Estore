import { Component, type ReactNode } from 'react'

export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  render() {
    if (!this.state.failed) return this.props.children
    const ar = document.documentElement.lang === 'ar'
    return <main className="empty-state" id="main"><img src="/brand/mt-luxe-monogram.png" width={80} alt="MT_LUXE"/><h1>{ar ? 'تعذر عرض الصفحة' : 'La page n’a pas pu s’afficher'}</h1><p>{ar ? 'أعد تحميل الصفحة للمحاولة مجدداً.' : 'Rechargez la page pour réessayer.'}</p><button className="button primary" onClick={() => window.location.reload()}>{ar ? 'إعادة تحميل الصفحة' : 'Recharger la page'}</button></main>
  }
}
