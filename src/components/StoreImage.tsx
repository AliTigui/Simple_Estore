import { useState, type ImgHTMLAttributes } from 'react'
import { useStore } from '../store'

type Props = ImgHTMLAttributes<HTMLImageElement> & { mobileSrc?: string; mobileMedia?: string }

export function StoreImage({ src, alt, className = '', mobileSrc, mobileMedia = '(max-width: 480px)', ...props }: Props) {
  const { t } = useStore()
  const [failedSource, setFailedSource] = useState('')
  const sourceKey = `${src}|${mobileSrc}|${mobileMedia}`
  const failed = failedSource === sourceKey
  const image = <img {...props}
    src={failed ? '/brand/mt-luxe-monogram.png' : src}
    alt={failed ? `${t('Photo indisponible', 'الصورة غير متاحة')}${alt ? ` — ${alt}` : ''}` : alt}
    className={`${className}${failed ? ' image-unavailable' : ''}`}
    onError={() => setFailedSource(sourceKey)}
  />
  return mobileSrc && !failed ? <picture><source media={mobileMedia} srcSet={mobileSrc}/>{image}</picture> : image
}
