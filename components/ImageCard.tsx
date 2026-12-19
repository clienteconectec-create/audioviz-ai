
import React from 'react';
import { GeneratedImage } from '../types';

interface ImageCardProps {
  image: GeneratedImage;
  onAnimate: () => void;
  onVariation: () => void;
}

const ImageCard: React.FC<ImageCardProps> = ({ image, onAnimate, onVariation }) => {
  const getAspectRatioClass = (ratio: string) => {
    switch (ratio) {
      case '16:9': return 'aspect-video';
      case '9:16': return 'aspect-[9/16]';
      case '4:3': return 'aspect-[4/3]';
      case '3:4': return 'aspect-[3/4]';
      default: return 'aspect-square';
    }
  };

  const styleLabels: Record<string, string> = {
    REALISTIC: 'Realista',
    COMIC: 'Quadrinhos',
    CARTOON: 'Desenho',
    CYBERPUNK: 'Cyberpunk',
    OIL_PAINTING: 'Pintura'
  };

  return (
    <div className={`glass rounded-xl overflow-hidden group hover:scale-[1.02] transition-all duration-300 border ${image.isVariation ? 'border-indigo-500/30' : 'border-white/5'} shadow-2xl`}>
      <div className={`relative overflow-hidden bg-slate-800 ${getAspectRatioClass(image.aspectRatio)}`}>
        {image.videoUrl ? (
          <video src={image.videoUrl} className="w-full h-full object-cover" controls autoPlay loop muted />
        ) : (
          <img src={image.url} alt={image.prompt} className={`w-full h-full object-cover transition-all duration-700 ${image.isVideoLoading ? 'opacity-30 blur-sm scale-110' : 'opacity-100 scale-100'}`} loading="lazy" />
        )}
        
        {image.isVideoLoading && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/40">
            <i className="fa-solid fa-film text-3xl text-blue-400 animate-bounce mb-2"></i>
            <span className="text-[10px] font-black uppercase tracking-widest text-white shadow-lg">Animando Cena</span>
            <span className="text-[8px] text-white/60 mt-1 uppercase font-mono">Engine Veo 3.1</span>
          </div>
        )}

        <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity p-4 flex flex-col justify-end">
          <p className="text-[11px] text-white font-medium line-clamp-3 leading-snug italic">"{image.prompt}"</p>
        </div>
        
        <div className="absolute top-2 left-2 px-2 py-0.5 bg-blue-600 rounded-full text-[9px] font-black text-white shadow-xl flex items-center">
          <i className="fa-solid fa-clock mr-1 opacity-70"></i>{image.audioTimestamp}
        </div>

        {image.isVariation && (
          <div className="absolute top-2 right-2 px-2 py-0.5 bg-indigo-600 rounded-full text-[9px] font-black text-white shadow-xl flex items-center">
            <i className="fa-solid fa-clone mr-1 opacity-70"></i>VARIAÇÃO
          </div>
        )}

        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 flex flex-col gap-2 opacity-0 group-hover:opacity-100 transition-all">
           {!image.videoUrl && !image.isVideoLoading && (
            <>
              <button onClick={onAnimate} className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-full shadow-2xl flex items-center gap-2 border border-white/20 whitespace-nowrap scale-90 hover:scale-100 transition-transform">
                <i className="fa-solid fa-play text-xs"></i><span className="text-[10px] font-black uppercase">Animar Vídeo</span>
              </button>
              <button onClick={onVariation} className="px-4 py-2 bg-purple-600 hover:bg-purple-500 text-white rounded-full shadow-2xl flex items-center gap-2 border border-white/20 whitespace-nowrap scale-90 hover:scale-100 transition-transform">
                <i className="fa-solid fa-wand-magic-sparkles text-xs"></i><span className="text-[10px] font-black uppercase">Criar Variações</span>
              </button>
            </>
          )}
        </div>
      </div>

      <div className="p-4 bg-slate-900/40 border-t border-white/5 space-y-2">
        {image.overlayText && (
          <div className="space-y-1">
            <span className="text-[10px] font-black text-indigo-400 uppercase tracking-widest block truncate">
              <i className="fa-solid fa-font mr-1"></i> {image.overlayText}
            </span>
            {image.descriptionText && (
              <span className="text-[9px] text-slate-400 block truncate italic">
                {image.descriptionText}
              </span>
            )}
          </div>
        )}
        <div className="flex items-center justify-between">
          <div className="flex flex-col">
            <span className="text-[9px] text-blue-400 font-black uppercase tracking-widest block">{image.videoUrl ? 'Render VEO' : 'Cena Estática'}</span>
            <span className="text-[9px] text-slate-500 uppercase font-mono">{styleLabels[image.style]} • {image.aspectRatio}</span>
          </div>
          <button onClick={() => {
            const link = document.createElement('a');
            link.href = image.videoUrl || image.url;
            link.download = `viz-${image.id}.${image.videoUrl ? 'mp4' : 'png'}`;
            link.click();
          }} className="w-8 h-8 rounded-lg bg-slate-800 hover:bg-slate-700 flex items-center justify-center text-gray-500 hover:text-white transition-all border border-white/5 shadow-inner">
            <i className="fa-solid fa-download text-[10px]"></i>
          </button>
        </div>
      </div>
    </div>
  );
};

export default ImageCard;
