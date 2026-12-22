import React, { useState } from 'react';
import { X, ZoomIn, ZoomOut, Maximize } from 'lucide-react';

interface LightboxProps {
  image: string;
  alt: string;
  onClose: () => void;
}

export default function Lightbox({ image, alt, onClose }: LightboxProps) {
  const [scale, setScale] = useState(1);

  const handleZoomIn = () => setScale(prev => Math.min(prev + 0.5, 4));
  const handleZoomOut = () => setScale(prev => Math.max(prev - 0.5, 1));

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/95 backdrop-blur-lg">
      <button 
        onClick={onClose}
        className="absolute top-6 right-6 z-10 text-white/70 hover:text-white transition-colors"
      >
        <X size={32} />
      </button>

      <div className="absolute bottom-6 left-1/2 -translate-x-1/2 flex items-center gap-4 bg-white/10 backdrop-blur-md px-6 py-3 rounded-full text-white z-10">
        <button onClick={handleZoomOut} disabled={scale === 1} className="hover:text-theme-accent disabled:opacity-50">
          <ZoomOut size={24} />
        </button>
        <span className="font-mono text-sm">{Math.round(scale * 100)}%</span>
        <button onClick={handleZoomIn} disabled={scale === 4} className="hover:text-theme-accent disabled:opacity-50">
          <ZoomIn size={24} />
        </button>
      </div>

      <div className="w-full h-full overflow-auto flex items-center justify-center cursor-zoom-in" onClick={handleZoomIn}>
        <img 
          src={image} 
          alt={alt}
          style={{ transform: `scale(${scale})`, transition: scale === 1 ? 'transform 0.3s ease' : 'none' }}
          className="max-w-full max-h-full object-contain cursor-move"
          onClick={(e) => e.stopPropagation()}
        />
      </div>
    </div>
  );
}
