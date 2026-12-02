import { useState } from 'react'
import { hueOf } from '../lib/utils'

export function RemoteCover({
  src,
  alt,
  className = '',
  rounded = 'rounded-lg',
}: {
  src?: string
  alt: string
  className?: string
  rounded?: string
}) {
  const [plain, setPlain] = useState(false)
  const [broken, setBroken] = useState(false)
  const hue = hueOf(alt)
  const showImage = !!src && !broken
  const isData = !!src && src.startsWith('data:')

  return (
    <div
      className={`relative overflow-hidden bg-[#0f1218] ${rounded} ${className}`}
      style={{
        background: `linear-gradient(135deg, hsl(${hue} 48% 38%), hsl(${(hue + 42) % 360} 48% 22%))`,
      }}
    >
      {showImage ? (
        <img
          key={isData ? 'data' : plain ? 'plain' : 'cors'}
          src={src}
          alt={alt}
          loading="lazy"
          draggable={false}
          crossOrigin={plain || isData ? undefined : 'anonymous'}
          referrerPolicy="no-referrer"
          className="absolute inset-0 h-full w-full object-cover"
          onError={() => {
            if (!plain) setPlain(true)
            else setBroken(true)
          }}
        />
      ) : (
        <span className="absolute inset-0 flex items-center justify-center text-lg font-black text-white/80">
          {alt.slice(0, 1)}
        </span>
      )}
    </div>
  )
}
