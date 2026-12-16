import { useState, type ComponentPropsWithoutRef, type ComponentPropsWithRef, type ReactNode } from 'react'
import { foundationCopy, type FoundationLocale } from './copy'

export type ReadingFrameProps = ComponentPropsWithoutRef<'section'> & {
  variant: 'book' | 'panel' | 'plain'
  as?: 'article' | 'section' | 'div'
  children: ReactNode
}

export function ReadingFrame({ as: Tag = 'div', variant, className, ...props }: ReadingFrameProps) {
  return <Tag {...props} className={className ? 'readingFrame ' + className : 'readingFrame'} data-variant={variant} />
}

type ImageSource = { src: string | null | undefined; width: number; height: number } |
  { src?: null; width?: never; height?: never }

export type ImageFrameProps = Omit<ComponentPropsWithRef<'figure'>, 'children'> & ImageSource & {
  variant: 'project' | 'portrait'
  locale: FoundationLocale
  alt: string
  caption?: ReactNode
  /** When supplied, replaces both unavailable media and its caption. */
  fallbackText?: string
}

// The source key resets only this subtree, not the reading anchor. By default
// captions (which can contain links) deliberately live outside it.
function FrameMedia({ src, width, height, alt, fallback, children }: {
  src?: string | null; width?: number; height?: number; alt: string; fallback: string; children?: ReactNode
}) {
  const [phase, setPhase] = useState<'loading' | 'ready' | 'error'>('loading')
  if (!src || phase === 'error') {
    return <p className="imageFallback" data-state={src ? 'error' : 'missing'}>{fallback}</p>
  }
  return <>
    <div className="imageMat" data-state={phase} aria-busy={phase === 'loading'}
      style={{ aspectRatio: width + ' / ' + height }}>
      <img src={src} width={width} height={height} alt={alt} decoding="async"
        onLoad={() => setPhase('ready')} onError={() => setPhase('error')} />
    </div>
    {children}
  </>
}

export function ImageFrame({
  src, width, height, alt, locale, caption, fallbackText, variant, className, ...props
}: ImageFrameProps) {
  const t = foundationCopy[locale]
  const source = src?.trim()
  const replacement = fallbackText?.trim()
  const label = caption != null && <figcaption>{caption}</figcaption>
  return <figure lang={locale} {...props} data-variant={variant}
    className={className ? 'imageFrame ' + className : 'imageFrame'}>
    <FrameMedia key={source} src={source} width={width} height={height} alt={alt}
      fallback={replacement || (variant === 'portrait' ? t.missingPortrait : t.missingImage)}>
      {replacement ? label : null}
    </FrameMedia>
    {!replacement && label}
  </figure>
}
