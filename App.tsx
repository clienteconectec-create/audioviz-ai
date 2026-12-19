
import React, { useState, useCallback } from 'react';
import { AppState, GeneratedImage, ProcessingStatus, ImageAspectRatio, ImageStyle, TextImpactStyle } from './types';
import { analyzeAudio, generateImage, animateImage, generateVariation } from './services/geminiService';
import AudioUploader from './components/AudioUploader';
import ImageCard from './components/ImageCard';

const RATIO_OPTIONS: { label: string, value: ImageAspectRatio, icon: string }[] = [
  { label: '1:1', value: '1:1', icon: 'fa-square' },
  { label: '16:9', value: '16:9', icon: 'fa-rectangle-wide' },
  { label: '9:16', value: '9:16', icon: 'fa-mobile-screen' },
  { label: '4:3', value: '4:3', icon: 'fa-window-maximize' },
  { label: '3:4', value: '3:4', icon: 'fa-file-image' }
];

const STYLE_OPTIONS: { label: string, value: ImageStyle, icon: string }[] = [
  { label: 'Realista', value: 'REALISTIC', icon: 'fa-camera' },
  { label: 'Quadrinhos', value: 'COMIC', icon: 'fa-mask' },
  { label: 'Desenho', value: 'CARTOON', icon: 'fa-wand-magic-sparkles' },
  { label: 'Cyberpunk', value: 'CYBERPUNK', icon: 'fa-bolt' },
  { label: 'Pintura', value: 'OIL_PAINTING', icon: 'fa-palette' }
];

const TEXT_IMPACT_OPTIONS: { label: string, value: TextImpactStyle, icon: string, color: string }[] = [
  { label: 'Neon Pop', value: 'NEON', icon: 'fa-lightbulb', color: 'text-pink-400' },
  { label: 'Impacto Bold', value: 'BOLD', icon: 'fa-bold', color: 'text-blue-400' },
  { label: 'Ouro Luxo', value: 'GOLD', icon: 'fa-crown', color: 'text-yellow-400' },
  { label: 'Retro Pop', value: 'RETRO', icon: 'fa-radio', color: 'text-orange-400' },
  { label: 'Graffiti', value: 'GRAFFITI', icon: 'fa-spray-can', color: 'text-green-400' },
  { label: 'Clean', value: 'CLEAN', icon: 'fa-sparkles', color: 'text-slate-300' },
  { label: 'Glitch Tech', value: 'GLITCH', icon: 'fa-microchip', color: 'text-cyan-400' },
  { label: 'Chrome 3D', value: 'CHROME', icon: 'fa-droplet', color: 'text-slate-100' },
  { label: 'Fogo Real', value: 'FIRE', icon: 'fa-fire', color: 'text-red-500' },
  { label: 'Cristal', value: 'CRYSTAL', icon: 'fa-gem', color: 'text-purple-300' },
  { label: 'Holograma', value: 'HOLOGRAPHIC', icon: 'fa-atom', color: 'text-indigo-400' },
  { label: 'Anime Style', value: 'ANIME', icon: 'fa-dragon', color: 'text-red-400' },
  { label: 'Premium', value: 'MINIMAL_PREMIUM', icon: 'fa-gem', color: 'text-slate-200' },
  { label: 'Urgência', value: 'SALES_URGENCY', icon: 'fa-clock', color: 'text-red-500' },
  { label: 'Confiança', value: 'TRUST_SERIF', icon: 'fa-shield-halved', color: 'text-blue-600' },
  { label: 'Tech Mono', value: 'MODERN_MONO', icon: 'fa-code', color: 'text-emerald-400' },
  { label: 'Bubble', value: 'BUBBLE_POP', icon: 'fa-circle-dot', color: 'text-yellow-300' },
  { label: 'Luxo Italic', value: 'LUXURY_ITALIC', icon: 'fa-signature', color: 'text-amber-200' },
  { label: 'Gamer', value: 'GAMER_TECH', icon: 'fa-gamepad', color: 'text-cyan-300' },
  { label: 'Orgânico', value: 'ORGANIC_HANDWRITTEN', icon: 'fa-pen-nib', color: 'text-orange-300' }
];

const App: React.FC = () => {
  const [images, setImages] = useState<GeneratedImage[]>([]);
  const [status, setStatus] = useState<ProcessingStatus>({ state: AppState.IDLE, message: '' });
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [selectedRatios, setSelectedRatios] = useState<ImageAspectRatio[]>(['1:1']);
  const [selectedStyle, setSelectedStyle] = useState<ImageStyle>('REALISTIC');
  const [selectedTextImpact, setSelectedTextImpact] = useState<TextImpactStyle>('BOLD');
  const [customText, setCustomText] = useState<string>('');
  const [customDescription, setCustomDescription] = useState<string>('');
  const [imageCount, setImageCount] = useState<number>(4);

  // Variation States
  const [variationModalTarget, setVariationModalTarget] = useState<GeneratedImage | null>(null);
  const [variationCopies, setVariationCopies] = useState<string>('');

  const toggleRatio = (ratio: ImageAspectRatio) => {
    setSelectedRatios(prev => {
      if (prev.includes(ratio)) {
        if (prev.length === 1) return prev;
        return prev.filter(r => r !== ratio);
      }
      return [...prev, ratio];
    });
  };

  const processFile = useCallback(async (file: File) => {
    try {
      setImages([]);
      setAudioUrl(URL.createObjectURL(file));
      setStatus({ state: AppState.UPLOADING, message: 'Lendo áudio...', progress: 5 });

      const reader = new FileReader();
      const audioBase64Promise = new Promise<string>((resolve) => {
        reader.onload = () => resolve((reader.result as string).split(',')[1]);
        reader.readAsDataURL(file);
      });

      const audioBase64 = await audioBase64Promise;
      setStatus({ state: AppState.ANALYZING, message: 'Analisando momentos do áudio...', progress: 20 });
      
      const scenes = await analyzeAudio(audioBase64, file.type, imageCount);
      if (scenes.length === 0) throw new Error("Não foi possível detectar cenas no áudio.");

      const totalOps = scenes.length * selectedRatios.length;
      let currentOp = 0;

      for (let i = 0; i < scenes.length; i++) {
        const scene = scenes[i];
        
        for (const ratio of selectedRatios) {
          currentOp++;
          setStatus({ 
            state: AppState.GENERATING, 
            message: `Gerando cena (${ratio}) inspirada em ${scene.timestamp}...`, 
            progress: 20 + (currentOp / totalOps) * 75 
          });

          const imageUrl = await generateImage(
            scene.prompt, 
            ratio, 
            selectedStyle, 
            customText, 
            customDescription,
            selectedTextImpact
          );

          setImages(prev => [...prev, {
            id: Math.random().toString(36).substr(2, 9),
            url: imageUrl,
            prompt: scene.prompt,
            audioTimestamp: scene.timestamp,
            timestamp: Date.now(),
            aspectRatio: ratio,
            style: selectedStyle,
            overlayText: customText,
            descriptionText: customDescription,
            textStyle: selectedTextImpact
          }]);
        }
      }

      setStatus({ state: AppState.COMPLETED, message: 'Criação finalizada!', progress: 100 });
    } catch (error: any) {
      console.error(error);
      const errStr = JSON.stringify(error);
      let errorMsg = error.message || 'Erro inesperado.';
      
      if (errStr.includes("429") || errorMsg.includes("429")) {
        errorMsg = "Limite de cota excedido. Aguarde um momento.";
      } else if (
        errStr.includes("403") ||
        errorMsg.includes("PERMISSION_DENIED") ||
        errorMsg.includes("API_KEY_MISSING")
      ) {
        errorMsg = "Permissão negada ou chave ausente. Verifique a chave de API configurada em Settings > Secrets.";
      }
      
      setStatus({ state: AppState.ERROR, message: errorMsg });
    }
  }, [selectedRatios, imageCount, selectedStyle, customText, customDescription, selectedTextImpact]);

  const handleAnimate = async (id: string) => {
    const image = images.find(img => img.id === id);
    if (!image) return;

    try {
      setImages(prev => prev.map(img => img.id === id ? { ...img, isVideoLoading: true } : img));
      const videoUrl = await animateImage(image.url, image.prompt, image.aspectRatio);
      setImages(prev => prev.map(img => img.id === id ? { ...img, videoUrl, isVideoLoading: false } : img));
    } catch (error: any) {
      console.error(error);
      const errStr = `${error?.message || ''} ${JSON.stringify(error || {})}`;
      const errorMsg = (errStr.includes("404") || errStr.includes("VEO_AUTH_ERROR"))
        ? "Sua chave de API não tem permissão para usar o modelo Veo. Verifique o faturamento em Settings > Secrets."
        : "Erro ao animar: " + (error.message || "Tente novamente mais tarde.");
      setStatus({ state: AppState.ERROR, message: errorMsg });
      setImages(prev => prev.map(img => img.id === id ? { ...img, isVideoLoading: false } : img));
    }
  };

  const handleProcessVariations = async () => {
    if (!variationModalTarget || !variationCopies.trim()) return;
    
    const target = variationModalTarget;
    const copies = variationCopies.split('\n').filter(line => line.trim() !== '');
    
    setVariationModalTarget(null);
    setStatus({ state: AppState.VARIATION_MODE, message: `Iniciando ${copies.length} variações...`, progress: 0 });

    const totalOps = copies.length * selectedRatios.length;
    let currentOp = 0;

    try {
      for (let i = 0; i < copies.length; i++) {
        const copy = copies[i];
        for (const ratio of selectedRatios) {
          currentOp++;
          setStatus({ 
            state: AppState.VARIATION_MODE, 
            message: `Gerando variação (${ratio}): "${copy}"...`, 
            progress: (currentOp / totalOps) * 100 
          });

          const imageUrl = await generateVariation(
            target.url,
            target.prompt,
            copy,
            target.descriptionText || "",
            selectedTextImpact,
            ratio
          );

          setImages(prev => [...prev, {
            id: Math.random().toString(36).substr(2, 9),
            url: imageUrl,
            prompt: target.prompt,
            audioTimestamp: target.audioTimestamp,
            timestamp: Date.now(),
            aspectRatio: ratio,
            style: target.style,
            overlayText: copy,
            descriptionText: target.descriptionText,
            textStyle: selectedTextImpact,
            isVariation: true,
            parentId: target.id
          }]);
        }
      }
      setStatus({ state: AppState.COMPLETED, message: 'Variações em massa concluídas!', progress: 100 });
    } catch (error: any) {
      console.error(error);
      setStatus({ state: AppState.ERROR, message: 'Erro ao gerar variações: ' + error.message });
    }
  };

  const isProcessing = status.state !== AppState.IDLE && status.state !== AppState.COMPLETED && status.state !== AppState.ERROR;

  return (
    <div className="min-h-screen bg-[#0f172a] text-slate-100 flex flex-col">
      <header className="py-6 px-8 glass sticky top-0 z-50 flex items-center justify-between">
        <div className="flex items-center space-x-3">
          <div className="w-10 h-10 bg-gradient-to-br from-blue-500 to-indigo-600 rounded-xl flex items-center justify-center shadow-lg shadow-blue-500/20">
            <i className="fa-solid fa-wave-square text-white text-xl"></i>
          </div>
          <h1 className="text-2xl font-bold tracking-tight">AudioViz <span className="gradient-text">AI</span></h1>
        </div>
      </header>

      <main className="flex-1 max-w-7xl mx-auto w-full px-4 py-12 space-y-16">
        <section className="text-center space-y-4">
          <h2 className="text-4xl md:text-6xl font-extrabold tracking-tight leading-tight">Remix de <span className="gradient-text">Criativos</span></h2>
          <p className="text-slate-400 text-lg max-w-2xl mx-auto">Gere dezenas de criativos de alta performance a partir de um único áudio ou imagem base com textos personalizados.</p>
        </section>

        <section className="space-y-10">
          <div className="grid grid-cols-1 lg:grid-cols-4 gap-8 max-w-6xl mx-auto">
            {/* Configurações de Estilo */}
            <div className="space-y-4 lg:col-span-1">
              <label className="text-xs font-bold text-slate-500 uppercase tracking-widest flex items-center">
                <i className="fa-solid fa-paintbrush mr-2"></i> Estilo da Cena
              </label>
              <div className="grid grid-cols-2 gap-2">
                {STYLE_OPTIONS.map(s => (
                  <button key={s.value} onClick={() => setSelectedStyle(s.value)} className={`p-2 rounded-lg border text-[9px] uppercase font-bold transition-all ${selectedStyle === s.value ? 'bg-blue-500/10 border-blue-500 text-blue-400' : 'bg-slate-800/50 border-slate-700 text-slate-500'}`}>
                    <i className={`fa-solid ${s.icon} block mb-1 text-xs text-center`}></i>
                    <span className="block text-center">{s.label}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Texto Personalizado e Impactos */}
            <div className="space-y-4 lg:col-span-2 glass p-6 rounded-2xl border-white/5 shadow-xl bg-slate-800/20">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-3">
                  <label className="text-xs font-bold text-indigo-400 uppercase tracking-widest flex items-center">
                    <i className="fa-solid fa-font mr-2"></i> Título Principal
                  </label>
                  <input 
                    type="text" 
                    placeholder="Ex: PROMOÇÃO HOJE" 
                    value={customText}
                    onChange={(e) => setCustomText(e.target.value)}
                    disabled={isProcessing}
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-indigo-500 transition-colors"
                  />
                </div>
                <div className="space-y-3">
                  <label className="text-xs font-bold text-slate-400 uppercase tracking-widest flex items-center">
                    <i className="fa-solid fa-align-left mr-2"></i> Descrição/Subtítulo
                  </label>
                  <input 
                    type="text" 
                    placeholder="Ex: 50% OFF em todo o site" 
                    value={customDescription}
                    onChange={(e) => setCustomDescription(e.target.value)}
                    disabled={isProcessing}
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-indigo-500 transition-colors"
                  />
                </div>
              </div>
              <div className="space-y-3">
                <label className="text-xs font-bold text-slate-500 uppercase tracking-widest flex items-center">
                  <i className="fa-solid fa-wand-magic-sparkles mr-2"></i> Estilo de Impacto (Popys)
                </label>
                <div className="grid grid-cols-3 md:grid-cols-4 gap-2">
                  {TEXT_IMPACT_OPTIONS.map(o => (
                    <button 
                      key={o.value} 
                      onClick={() => setSelectedTextImpact(o.value)} 
                      className={`p-2 rounded-lg border flex flex-col items-center justify-center transition-all ${selectedTextImpact === o.value ? 'bg-indigo-500/20 border-indigo-500 shadow-lg' : 'bg-slate-900/50 border-slate-800 text-slate-500'}`}
                    >
                      <i className={`fa-solid ${o.icon} text-lg mb-1 ${selectedTextImpact === o.value ? o.color : ''}`}></i>
                      <span className="text-[8px] font-black uppercase text-center leading-tight">{o.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Dimensões e Quantidade */}
            <div className="space-y-6 lg:col-span-1">
              <div className="space-y-3">
                <label className="text-xs font-bold text-slate-500 uppercase tracking-widest">Dimensões (Selecione múltiplas)</label>
                <div className="grid grid-cols-3 gap-2">
                  {RATIO_OPTIONS.map(o => (
                    <button 
                      key={o.value} 
                      onClick={() => toggleRatio(o.value)} 
                      className={`p-2 rounded-lg border text-[9px] font-bold transition-all ${selectedRatios.includes(o.value) ? 'bg-indigo-500/10 border-indigo-500 text-indigo-400' : 'bg-slate-800/50 border-slate-700 text-slate-500'}`}
                    >
                      {o.value}
                    </button>
                  ))}
                </div>
              </div>
              <div className="space-y-3">
                <div className="flex justify-between items-center">
                  <label className="text-xs font-bold text-slate-500 uppercase tracking-widest">Quantidade: {imageCount}</label>
                </div>
                <input type="range" min="1" max="60" value={imageCount} onChange={(e) => setImageCount(parseInt(e.target.value))} className="w-full h-2 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-blue-500" disabled={isProcessing} />
                <div className="flex justify-between text-[10px] text-slate-600 font-mono"><span>1</span><span>30</span><span>60</span></div>
              </div>
            </div>
          </div>

          <AudioUploader onFileSelect={processFile} disabled={isProcessing} />

          {isProcessing && (
            <div className="max-w-2xl mx-auto space-y-4">
              <div className="flex justify-between text-xs font-bold uppercase tracking-widest text-blue-400 animate-pulse">
                <span>{status.message}</span>
                <span>{Math.round(status.progress || 0)}%</span>
              </div>
              <div className="w-full bg-slate-800 rounded-full h-1.5 overflow-hidden">
                <div className="bg-gradient-to-r from-blue-500 via-indigo-500 to-purple-500 h-full transition-all duration-700" style={{ width: `${status.progress}%` }}></div>
              </div>
            </div>
          )}

          {status.state === AppState.ERROR && (
            <div className="max-w-2xl mx-auto p-4 bg-red-500/10 border border-red-500/20 rounded-xl text-red-400 text-sm font-medium flex justify-between items-center">
              <span><i className="fa-solid fa-circle-exclamation mr-2"></i>{status.message}</span>
              <button onClick={() => setStatus({ state: AppState.IDLE, message: '' })} className="text-xs font-black uppercase underline">OK</button>
            </div>
          )}
        </section>

        {(audioUrl || images.length > 0) && (
          <section className="space-y-12 animate-in fade-in duration-1000">
            {audioUrl && (
              <div className="glass max-w-xl mx-auto p-6 rounded-2xl flex flex-col items-center space-y-4 border border-slate-700/50">
                <span className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">Áudio Fonte</span>
                <audio controls className="w-full h-10" src={audioUrl}></audio>
              </div>
            )}

            {images.length > 0 && (
              <div className="space-y-8">
                <div className="flex items-center justify-between border-b border-slate-800 pb-4">
                  <h3 className="text-xl font-bold">Galeria de Resultados</h3>
                  <span className="text-[10px] font-mono text-slate-500 uppercase">{images.length} ativos gerados</span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
                  {images.map(img => (
                    <ImageCard 
                      key={img.id} 
                      image={img} 
                      onAnimate={() => handleAnimate(img.id)} 
                      onVariation={() => setVariationModalTarget(img)}
                    />
                  ))}
                  {isProcessing && images.length < (imageCount + (status.state === AppState.VARIATION_MODE ? 5 : 0)) && (
                    <div className="glass rounded-xl aspect-square flex flex-col items-center justify-center space-y-2 opacity-50 border-dashed border-2 border-slate-700 animate-pulse">
                      <i className="fa-solid fa-wand-magic-sparkles text-2xl text-slate-600"></i>
                      <span className="text-[9px] font-bold text-slate-600 uppercase">Gerando Ativo...</span>
                    </div>
                  )}
                </div>
              </div>
            )}
          </section>
        )}
      </main>

      {/* Variation Modal */}
      {variationModalTarget && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="glass max-w-2xl w-full rounded-3xl overflow-hidden flex flex-col max-h-[90vh]">
            <div className="p-6 border-b border-slate-800 flex justify-between items-center bg-slate-900/50">
              <div className="flex items-center gap-3">
                <i className="fa-solid fa-clone text-purple-500"></i>
                <h3 className="text-xl font-bold">Gerar Variações em Massa</h3>
              </div>
              <button onClick={() => setVariationModalTarget(null)} className="text-slate-500 hover:text-white transition-colors">
                <i className="fa-solid fa-xmark text-xl"></i>
              </button>
            </div>
            
            <div className="flex-1 overflow-y-auto p-6 space-y-8">
              <div className="flex gap-4">
                <div className="w-32 aspect-square rounded-xl overflow-hidden border border-white/10 shrink-0">
                  <img src={variationModalTarget.url} className="w-full h-full object-cover" alt="Base" />
                </div>
                <div className="space-y-1">
                  <span className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">Imagem Base</span>
                  <p className="text-xs text-slate-400 line-clamp-3 italic">"{variationModalTarget.prompt}"</p>
                </div>
              </div>

              <div className="space-y-4">
                <label className="text-xs font-bold text-indigo-400 uppercase tracking-widest block">Insira as novas copies (Uma por linha)</label>
                <textarea 
                  className="w-full bg-slate-900/50 border border-slate-700 rounded-xl p-4 text-sm focus:outline-none focus:border-indigo-500 transition-colors h-48 font-mono"
                  placeholder="Ex:&#10;50% DE DESCONTO&#10;FRETE GRÁTIS&#10;ÚLTIMAS VAGAS&#10;APROVEITE AGORA"
                  value={variationCopies}
                  onChange={(e) => setVariationCopies(e.target.value)}
                />
                <p className="text-[10px] text-slate-500 italic">Cada linha gerará uma nova imagem mantendo o estilo original mas trocando a copy.</p>
              </div>

              <div className="space-y-4">
                <label className="text-xs font-bold text-slate-500 uppercase tracking-widest block">Estilo da Fonte</label>
                <div className="grid grid-cols-3 md:grid-cols-4 gap-2">
                  {TEXT_IMPACT_OPTIONS.map(o => (
                    <button 
                      key={o.value} 
                      onClick={() => setSelectedTextImpact(o.value)} 
                      className={`p-2 rounded-lg border flex flex-col items-center justify-center transition-all ${selectedTextImpact === o.value ? 'bg-indigo-500/20 border-indigo-500 shadow-lg' : 'bg-slate-900/50 border-slate-800 text-slate-500'}`}
                    >
                      <i className={`fa-solid ${o.icon} text-sm mb-1 ${selectedTextImpact === o.value ? o.color : ''}`}></i>
                      <span className="text-[8px] font-black uppercase text-center leading-tight">{o.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="p-6 border-t border-slate-800 bg-slate-900/50 flex gap-4">
              <button 
                onClick={() => setVariationModalTarget(null)}
                className="flex-1 py-3 rounded-xl border border-slate-700 font-bold uppercase text-xs hover:bg-slate-800 transition-colors"
              >
                Cancelar
              </button>
              <button 
                onClick={handleProcessVariations}
                disabled={!variationCopies.trim()}
                className="flex-[2] py-3 rounded-xl bg-gradient-to-r from-indigo-600 to-purple-600 font-bold uppercase text-xs shadow-lg shadow-indigo-500/20 hover:scale-[1.02] transition-all disabled:opacity-50 disabled:scale-100"
              >
                Gerar Todas as Variações
              </button>
            </div>
          </div>
        </div>
      )}

      <footer className="py-8 px-8 border-t border-slate-800 text-center text-slate-600 text-[10px] uppercase font-bold tracking-widest bg-slate-900/50">
        <p>© 2024 AudioViz AI • Google Veo 3.1 & Gemini 2.5</p>
      </footer>
    </div>
  );
};

export default App;
