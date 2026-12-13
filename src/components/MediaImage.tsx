import { useEffect, useState } from 'react';
import { Layers } from 'lucide-react';

interface MediaImageProps {
  src?: string;
  alt: string;
  className?: string;
  fallbackTitle?: string;
  priority?: boolean;
}

export function MediaImage({
  src,
  alt,
  className = '',
  fallbackTitle,
  priority = false,
}: MediaImageProps) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#16161A] via-[#20293B] to-[#0E0E10] text-[#A19C96] p-4 ${className}`}
        role="img"
        aria-label={alt}
      >
        <Layers className="w-7 h-7 text-[#DC4A50]/70 mb-2" />
        {fallbackTitle && (
          <span className="text-xs font-medium text-[#D6D3CE] text-center line-clamp-2 max-w-[80%]">
            {fallbackTitle}
          </span>
        )}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
      loading={priority ? 'eager' : 'lazy'}
    />
  );
}
