import type { CSSProperties } from 'react'
import { ArrowUpRight } from 'lucide-react'
import type { LandingContent, LandingSection } from '../../shared/landing'
import type { Lang } from '../types'
import { StoreLink } from '../navigation'

const imageStyle = (section: LandingSection): CSSProperties => ({
  '--image-position': `${section.image_x}% ${section.image_y}%`,
  '--mobile-image-position': `${section.mobile_image_x}% ${section.mobile_image_y}%`,
} as CSSProperties)

function LandingImage({ section, lang, hero, previewMobile }: { section: LandingSection; lang: Lang; hero?: boolean; previewMobile?: boolean }) {
  return <picture>
    {section.mobile_image && <source media={previewMobile === undefined ? '(max-width: 480px)' : previewMobile ? '(min-width: 0px)' : '(min-width: 99999px)'} srcSet={section.mobile_image}/>}
    <img className={hero ? 'hero-image' : undefined} src={section.image} alt={section.image_alt[lang]} style={imageStyle(section)} loading={hero ? 'eager' : 'lazy'} fetchPriority={hero ? 'high' : 'auto'}/>
  </picture>
}

export function LandingHero({ content, lang, previewMobile }: { content: LandingContent['hero']; lang: Lang; previewMobile?: boolean }) {
  return <section className="hero container landing-hero">
    <div className="hero-copy">
      {content.eyebrow[lang] && <div className="hero-eyebrow"><span/>{content.eyebrow[lang]}</div>}
      <h1>{content.title[lang]}{content.highlight[lang] && <><br/><span>{content.highlight[lang]}</span></>}</h1>
      {content.description[lang] && <p>{content.description[lang]}</p>}
      {(content.button_label[lang] || content.note[lang]) && <div className="hero-cta">{content.button_label[lang] && <StoreLink href={content.button_link} className="button primary">{content.button_label[lang]}<ArrowUpRight size={18}/></StoreLink>}{content.note[lang] && <span className="hero-cta-note">{content.note[lang]}</span>}</div>}
    </div>
    <div className="hero-visual">
      <LandingImage section={content} lang={lang} hero previewMobile={previewMobile}/>
      {content.image_top[lang] && <span className="hero-image-top">{content.image_top[lang]}</span>}
      {content.image_side[lang] && <span className="hero-side-label">{content.image_side[lang]}</span>}
      {(content.image_eyebrow[lang] || content.image_title[lang]) && <div className="hero-image-bottom"><div><span>{content.image_eyebrow[lang]}</span><h2>{content.image_title[lang]}</h2></div>{content.button_label[lang] && <StoreLink href={content.button_link} className="hero-image-link" aria-label={content.button_label[lang]}><ArrowUpRight size={24}/></StoreLink>}</div>}
    </div>
  </section>
}
