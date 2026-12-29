import { useEffect, useState } from 'react'

interface Props {
  src?: string
  alt: string
  className?: string
  imgClassName?: string
}

/** Warm food photo with branded SVG fallback when missing or failing to load. */
export function FoodImage({ src, alt, className = '', imgClassName = '' }: Props) {
  const [failed, setFailed] = useState(false)
  useEffect(() => { setFailed(false) }, [src])
  const finalSrc = !src || failed ? '/food/fallback.svg' : src
  return (
    <div className={`relative overflow-hidden bg-process-soft ${className}`}>
      <img
        src={finalSrc}
        alt={failed || !src ? `${alt} — ilustrasi bermerek Kedai Kuah Kuwi` : alt}
        loading="lazy"
        draggable={false}
        onError={() => setFailed(true)}
        className={`h-full w-full object-cover ${imgClassName}`}
      />
    </div>
  )
}
