import defaults from './landing.json'

export type BilingualText = { fr: string; ar: string }
export type LandingContent = typeof defaults
export type LandingSection = LandingContent['hero'] | LandingContent['editorial']
export const defaultLanding: LandingContent = defaults
