import { useState } from 'react';
import { Mountain } from 'lucide-react';

interface TourImageProps {
  src: string;
  alt: string;
  title?: string;
  className?: string;
}

export function TourImage({ src, alt, title, className = '' }: TourImageProps) {
  const [failed, setFailed] = useState(false);

  if (failed || !src) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-cyan-900 via-slate-800 to-slate-900 text-white p-6 text-center ${className}`}
        role="img"
        aria-label={alt}
      >
        <Mountain className="w-10 h-10 text-cyan-300 mb-2" />
        <span className="text-sm font-medium text-slate-100 line-clamp-2">
          {title || alt}
        </span>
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
    />
  );
}
