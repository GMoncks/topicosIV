import React, { useState, useEffect, useCallback, useMemo } from 'react';

interface GameTrailerModalProps {
  trailerUrl: string | null;
  gameTitle: string;
  isOpen: boolean;
  onClose: () => void;
}

function extractYouTubeVideoId(url: string | null): string | null {
  if (!url) return null;
  const patterns = [
    /(?:youtube\.com\/watch\?v=)([a-zA-Z0-9_-]{11})/,
    /(?:youtube\.com\/embed\/)([a-zA-Z0-9_-]{11})/,
    /(?:youtube\.com\/shorts\/)([a-zA-Z0-9_-]{11})/,
    /(?:youtu\.be\/)([a-zA-Z0-9_-]{11})/,
  ];
  for (const pattern of patterns) {
    const match = url.match(pattern);
    if (match && match[1]) return match[1];
  }
  return null;
}

function isYouTubeUrl(url: string | null): boolean {
  if (!url) return false;
  return url.includes('youtube.com') || url.includes('youtu.be');
}

function isDirectVideoUrl(url: string | null): boolean {
  if (!url) return false;
  return /\.(mp4|webm|ogg)(\?.*)?$/i.test(url);
}

export const GameTrailerModal: React.FC<GameTrailerModalProps> = ({
  trailerUrl,
  gameTitle,
  isOpen,
  onClose,
}) => {
  const [activeVideoId, setActiveVideoId] = useState<string | null>(null);
  const [isDirectVideo, setIsDirectVideo] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [showFallback, setShowFallback] = useState(false);

  const hasTrailer = useMemo(() => !!trailerUrl && trailerUrl.trim().length > 0, [trailerUrl]);

  // Extrair YouTube ID para uso no fallback
  const youtubeId = useMemo(() => {
    if (!trailerUrl) return null;
    return extractYouTubeVideoId(trailerUrl);
  }, [trailerUrl]);

  useEffect(() => {
    if (!isOpen || !hasTrailer) return;
    setIsLoading(true);
    setShowFallback(false);
    const ytId = extractYouTubeVideoId(trailerUrl);
    const directVideo = isDirectVideoUrl(trailerUrl);
    if (ytId) { setActiveVideoId(ytId); setIsDirectVideo(false); }
    else if (directVideo) { setActiveVideoId(trailerUrl); setIsDirectVideo(true); }
    else { setActiveVideoId(null); setIsDirectVideo(false); }
    // Timeout: se o iframe não carregar em 8s, mostra fallback
    const timeout = setTimeout(() => {
      setShowFallback(true);
    }, 8000);
    setTimeout(() => setIsLoading(false), 500);
    return () => clearTimeout(timeout);
  }, [isOpen, hasTrailer, trailerUrl]);

  const handleClose = useCallback(() => { setActiveVideoId(null); setIsLoading(false); onClose(); }, [onClose]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => { if (e.key === 'Escape') handleClose(); };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, handleClose]);

  const youtubeEmbedUrl = useMemo(() => {
    if (!activeVideoId || isDirectVideo) return '';
    return `https://www.youtube.com/embed/${activeVideoId}?autoplay=1&rel=0`;
  }, [activeVideoId, isDirectVideo]);

  const youtubeWatchUrl = useMemo(() => {
    if (!trailerUrl) return '';
    if (isYouTubeUrl(trailerUrl)) return trailerUrl;
    if (activeVideoId) return `https://www.youtube.com/watch?v=${activeVideoId}`;
    return '';
  }, [trailerUrl, activeVideoId]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 bg-black/90 backdrop-blur-sm z-[60] flex items-center justify-center p-4 animate-fade-in"
      onClick={handleClose}
    >
      <div
        className="bg-[#1a1a2e] rounded-2xl max-w-5xl w-full max-h-[95vh] overflow-y-auto border border-red-900/40 shadow-2xl shadow-red-950/20 relative flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={handleClose}
          aria-label="Fechar trailer"
          className="absolute top-4 right-4 z-50 w-10 h-10 bg-black/75 hover:bg-red-600 text-white rounded-full flex items-center justify-center transition-all shadow-xl border border-white/10 hover:scale-105 cursor-pointer"
        >
          <i className="fa-solid fa-xmark text-lg pointer-events-none"></i>
        </button>
        <div className="px-8 pt-8 pb-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-red-600/20 border border-red-600/40 flex items-center justify-center text-red-400 shadow-[0_0_12px_rgba(220,38,38,0.3)]">
            <i className="fa-solid fa-film text-base"></i>
          </div>
          <div>
            <h2 className="text-xl font-display font-bold text-white flex items-center gap-2">
              <span>Trailer &mdash; {gameTitle}</span>
              <span className="text-[11px] px-2 py-0.5 rounded-full bg-red-950/60 text-red-300 border border-red-800/40 font-semibold uppercase tracking-wider">Oficial</span>
            </h2>
            <p className="text-xs text-gray-500 mt-0.5">Assista ao trailer oficial do jogo</p>
          </div>
        </div>
        <div className="px-8 pb-6 flex-1">
          {isLoading ? (
            <div className="aspect-video bg-black/60 rounded-xl flex items-center justify-center border border-gray-800">
              <div className="flex flex-col items-center gap-3">
                <i className="fa-solid fa-spinner fa-spin text-3xl text-red-400"></i>
                <p className="text-sm text-gray-400">Carregando trailer...</p>
              </div>
            </div>
          ) : hasTrailer ? (
            <div className="relative aspect-video bg-black rounded-xl overflow-hidden border border-gray-800 shadow-inner group select-none">
              {showFallback && youtubeId ? (
                <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-zinc-900 via-zinc-800 to-zinc-950 p-8 text-center">
                  <i className="fa-solid fa-circle-exclamation text-6xl text-yellow-400/60 mb-4"></i>
                  <h4 className="text-lg font-bold text-white mb-2">Trailer indisponível para incorporação</h4>
                  <p className="text-sm text-gray-400 mb-6 max-w-md">
                    O vídeo não pôde ser carregado neste player. Isso pode ocorrer por restrições regionais ou de privacidade.
                  </p>
                  <div className="flex flex-col sm:flex-row gap-3">
                    <a
                      href={`https://www.youtube.com/watch?v=${youtubeId}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 px-6 py-3 bg-red-600 hover:bg-red-500 text-white font-bold rounded-xl transition shadow-lg shadow-red-950/40 cursor-pointer"
                    >
                      <i className="fa-brands fa-youtube text-xl"></i><span>Assistir no YouTube</span>
                    </a>
                    <button
                      type="button"
                      onClick={() => { setShowFallback(false); }}
                      className="inline-flex items-center gap-2 px-6 py-3 bg-white/10 hover:bg-white/20 text-white font-bold rounded-xl transition border border-white/20 cursor-pointer"
                    >
                      <i className="fa-solid fa-rotate"></i><span>Tentar novamente</span>
                    </button>
                  </div>
                </div>
              ) : !isDirectVideo && youtubeEmbedUrl ? (
                <iframe
                  src={youtubeEmbedUrl}
                  title={`Trailer de ${gameTitle}`}
                  className="w-full h-full"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
                  allowFullScreen
                  loading="lazy"
                  onLoad={() => { setShowFallback(false); }}
                  onError={() => { setShowFallback(true); }}
                />
              ) : isDirectVideo && activeVideoId ? (
                <video controls autoPlay className="w-full h-full" preload="metadata">
                  <source src={activeVideoId} type="video/mp4" />
                  Seu navegador não suporta vídeo HTML5.
                </video>
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-zinc-900 via-zinc-800 to-zinc-950 p-8 text-center">
                  <i className="fa-solid fa-circle-play text-6xl text-red-400/60 mb-4"></i>
                  <h4 className="text-lg font-bold text-white mb-2">Trailer não pode ser exibido aqui</h4>
                  <p className="text-sm text-gray-400 mb-6 max-w-md">O formato do vídeo não permite incorporação direta.</p>
                  <a href={trailerUrl || '#'} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 px-6 py-3 bg-red-600 hover:bg-red-500 text-white font-bold rounded-xl transition shadow-lg shadow-red-950/40 cursor-pointer">
                    <i className="fa-brands fa-youtube text-xl"></i><span>Acessar no YouTube</span>
                  </a>
                </div>
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300 pointer-events-none">
                <div className="absolute bottom-4 left-4 right-4 flex items-center justify-between">
                  <span className="text-xs text-white/80 font-medium">{isDirectVideo ? 'Vídeo direto' : 'Trailer oficial'}</span>
                  <a href={youtubeWatchUrl || trailerUrl || '#'} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-black/60 hover:bg-red-600/80 text-white text-xs font-semibold rounded-lg border border-white/10 transition cursor-pointer backdrop-blur-sm">
                    <i className="fa-brands fa-youtube text-red-400 group-hover:text-white"></i><span>Assistir</span>
                  </a>
                </div>
              </div>
            </div>
          ) : (
            <div className="aspect-video bg-black/40 rounded-xl flex flex-col items-center justify-center border-2 border-dashed border-gray-800 text-center p-8">
              <i className="fa-solid fa-circle-play text-4xl text-red-400/50 mb-3"></i>
              <h4 className="text-base font-semibold text-gray-300 mb-1">Sem trailer no catálogo MIST</h4>
              <p className="text-xs text-gray-500 max-w-sm mb-5">Nenhum trailer oficial foi cadastrado para este jogo ainda. Busque no YouTube:</p>
              <a
                href={`https://www.youtube.com/results?search_query=${encodeURIComponent(gameTitle + ' trailer oficial')}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-6 py-3 bg-red-600 hover:bg-red-500 text-white font-bold rounded-xl transition shadow-lg shadow-red-950/40 cursor-pointer"
              >
                <i className="fa-brands fa-youtube text-xl"></i><span>Buscar no YouTube</span>
              </a>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
