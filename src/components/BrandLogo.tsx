import { brand } from '../../shared/brand'

export function BrandLogo({ full = false }: { full?: boolean }) {
  if (full) return <img className="brand-logo-full" src="/brand/mt-luxe-logo.png" alt={`${brand.name} — ${brand.tagline}`} width={512} height={432}/>
  return <span className="brand-lockup">
    <img src="/brand/mt-luxe-monogram.png" alt="" width={350} height={275}/>
    <span className="brand-lettering"><strong>{brand.name}</strong><small>{brand.tagline}</small></span>
  </span>
}
