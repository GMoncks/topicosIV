import React, { useEffect, useState, useMemo, useCallback } from 'react';
import { GameDetailApiResponse, ReviewApiResponse, storeApi } from '../api/client';
import { GameItem } from '../types';
import { useCart } from '../context/CartContext';
import { ReviewFormModal } from './ReviewFormModal';
import { ReviewsList } from './ReviewsList';
import { ScreenshotsGallery } from './ScreenshotsGallery';
import { GameTrailerModal } from './GameTrailerModal';

interface GameDetailModalProps {
  gameId: number | null;
  onClose: () => void;
  onBuy: (gameId: number, price: number, title: string) => void;
  onWishlistToggle?: (gameId: number, inWishlist: boolean) => void;
  isAuthenticated: boolean;
  isOwned?: boolean;
  onOpenAuth: () => void;
  currentUserId?: number;
  relevantInfo?: string | null;
}

const GameDetailModalComponent: React.FC<GameDetailModalProps> = ({
  gameId,
  onClose,
  onBuy,
  onWishlistToggle,
  isAuthenticated,
  isOwned = false,
  onOpenAuth,
  currentUserId,
  relevantInfo,
}) => {
  const [game, setGame] = useState<GameDetailApiResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedScreenshotIndex, setSelectedScreenshotIndex] = useState<number>(0);
  const [inWishlist, setInWishlist] = useState(false);
  const [wishlistLoading, setWishlistLoading] = useState(false);
  const [isReviewFormOpen, setIsReviewFormOpen] = useState(false);
  const [myReview, setMyReview] = useState<ReviewApiResponse | null>(null);
  const [isTrailerModalOpen, setIsTrailerModalOpen] = useState(false);

  const { isInCart, toggleCart } = useCart();
  const inCart = game ? isInCart(game.id) : false;

  const handleToggleCart = useCallback(() => {
    if (!game) return;
    const gameItem: GameItem = {
      id: String(game.id),
      title: game.title,
      category: 'JOGO',
      publisherOrParent: game.publisher,
      tags: game.tags?.join(', '),
      image: game.banner_url || `https://placehold.co/400x200/1e3a8a/fff?text=${encodeURIComponent(game.title)}`,
      currentPrice: game.price,
    };
    toggleCart(gameItem);
  }, [game, toggleCart]);

  const hasAuthToken = typeof localStorage !== 'undefined' && !!localStorage.getItem('mist_token');

  // Fecha o modal de detalhes, emite o toast informativo de 5s e abre a tela de autenticação
  const handleUnauthenticatedAction = useCallback(() => {
    onClose();
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('mist:toast', {
        detail: 'Usuário não autenticado. Realize o login',
      }));
    }
    onOpenAuth();
  }, [onClose, onOpenAuth]);

  useEffect(() => {
    if (!gameId) return;

    let isMounted = true;
    setLoading(true);
    setError(null);
    setGame(null);
    setSelectedScreenshotIndex(0);
    setInWishlist(false);

    storeApi.getGameDetails(gameId)
      .then(data => {
        if (isMounted) {
          setGame(data);
          setSelectedScreenshotIndex(0);
        }
      })
      .catch(err => {
        if (isMounted) {
          setError('Não foi possível carregar os detalhes do jogo.');
          console.error(err);
        }
      })
      .finally(() => {
        if (isMounted) {
          setLoading(false);
        }
      });
      
    // Consulta a wishlist inicial caso o usuário esteja autenticado
    if (isAuthenticated || hasAuthToken) {
      storeApi.getWishlist().then(items => {
        if (isMounted && Array.isArray(items)) {
          setInWishlist(items.some(i => Number(i.game_id) === Number(gameId)));
        }
      }).catch(err => console.error(err));
    }

    return () => {
      isMounted = false;
    };
  }, [gameId, isAuthenticated, hasAuthToken]);

  // Toggle otimista suave: inverte o estado imediatamente sem alterar layouts ou causar flickering
  const handleWishlistToggle = async () => {
    if (!isAuthenticated && !hasAuthToken) {
      handleUnauthenticatedAction();
      return;
    }
    if (!gameId || wishlistLoading) return;

    const nextState = !inWishlist;
    setInWishlist(nextState);
    if (onWishlistToggle) onWishlistToggle(gameId, nextState);

    try {
      setWishlistLoading(true);
      if (nextState) {
        await storeApi.addToWishlist(gameId);
      } else {
        await storeApi.removeFromWishlist(gameId);
      }
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('mist:wishlist-updated'));
      }
    } catch (err) {
      console.error('Erro ao atualizar wishlist:', err);
      // Reverte o estado em caso de falha da requisição
      setInWishlist(!nextState);
      if (onWishlistToggle) onWishlistToggle(gameId, !nextState);
    } finally {
      setWishlistLoading(false);
    }
  };

  const handleReviewsLoaded = useCallback(
    (reviews: ReviewApiResponse[]) => {
      setMyReview(
        currentUserId !== undefined ? reviews.find((r) => r.user_id === currentUserId) ?? null : null
      );
    },
    [currentUserId]
  );

  const handleReviewSubmitted = useCallback((review: ReviewApiResponse) => {
    setMyReview(review);
  }, []);

  const screenshots = useMemo(() => {
    return game?.screenshots && game.screenshots.length > 0 ? game.screenshots : [];
  }, [game]);

  const defaultRelevantMessage = useMemo(() => {
    if (!game) return null;
    if (game.discount_percentage && game.discount_percentage > 0) {
      return `Título com oferta imperdível de ${game.discount_percentage}% OFF na loja MIST. Excelente pontuação de ${game.review_score}/10 com suporte integral e conquistas da comunidade.`;
    }
    if (game.review_score >= 9.0) {
      return `Altamente aclamado pela crítica com nota ${game.review_score}/10 na categoria ${game.category}. Recomendado para jogadores que apreciam experiências imersivas.`;
    }
    return `Jogo em destaque na categoria ${game.category}. Explore a jogabilidade, capturas e avaliações completas na plataforma MIST.`;
  }, [game]);

  const effectiveRelevantInfo = relevantInfo || defaultRelevantMessage;

  const hasPrevScreenshot = selectedScreenshotIndex > 0;
  const hasNextScreenshot = selectedScreenshotIndex < screenshots.length - 1;

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowLeft') {
        setSelectedScreenshotIndex(prev => (prev > 0 ? prev - 1 : prev));
      } else if (e.key === 'ArrowRight' && screenshots.length > 0) {
        setSelectedScreenshotIndex(prev => (prev < screenshots.length - 1 ? prev + 1 : prev));
      }
    };
    if (gameId) {
      window.addEventListener('keydown', handleKeyDown);
      return () => window.removeEventListener('keydown', handleKeyDown);
    }
  }, [gameId, onClose, screenshots.length]);

  if (!gameId) return null;

  const currentScreenshot = screenshots[selectedScreenshotIndex] || game?.banner_url;

  return (
    <div 
      className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-fade-in"
      onClick={onClose}
    >
      <div 
        className="bg-brand-card rounded-2xl max-w-5xl w-full max-h-[95vh] overflow-y-auto border border-gray-700 shadow-2xl relative flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Botão de Fechar com alto z-index */}
        <button 
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onClose();
          }}
          aria-label="Fechar modal"
          className="absolute top-4 right-4 z-50 w-10 h-10 bg-black/75 hover:bg-black text-white rounded-full flex items-center justify-center transition-all shadow-xl border border-white/20 hover:scale-105 cursor-pointer"
        >
          <i className="fa-solid fa-xmark text-lg pointer-events-none"></i>
        </button>

        {loading ? (
          <div className="flex flex-col items-center justify-center py-32">
            <i className="fa-solid fa-spinner fa-spin text-4xl text-brand-purple mb-4"></i>
            <p className="text-gray-400">Carregando detalhes...</p>
          </div>
        ) : error ? (
          <div className="flex flex-col items-center justify-center py-32">
            <i className="fa-solid fa-triangle-exclamation text-4xl text-red-400 mb-4"></i>
            <p className="text-red-300">{error}</p>
            <button 
              type="button"
              onClick={onClose}
              className="mt-6 bg-brand-surface border border-gray-700 px-6 py-2 rounded-lg hover:border-gray-500 transition"
            >
              Voltar
            </button>
          </div>
        ) : game ? (
          <>
            <div className="relative h-64 md:h-80 w-full shrink-0">
              <div className="absolute inset-0 bg-gradient-to-t from-brand-card via-brand-card/20 to-transparent z-10 pointer-events-none"></div>
              <img 
                src={game.banner_url} 
                alt={game.title} 
                className="w-full h-full object-cover"
              />
              <div className="absolute bottom-0 left-0 p-8 z-20 w-full flex flex-col md:flex-row md:items-end justify-between gap-6 pointer-events-none">
                <div className="w-full">
                  <h1 className="text-4xl md:text-5xl font-display font-bold text-white mb-2">{game.title}</h1>
                  <div className="flex flex-wrap gap-2 text-sm text-gray-300 items-center justify-between w-full">
                    <div className="flex flex-wrap gap-2 items-center">
                      <span className="bg-brand-surface/80 px-2 py-1 rounded text-white font-medium border border-gray-700">
                        {game.developer}
                      </span>
                      <span className="bg-brand-surface/80 px-2 py-1 rounded text-brand-purple font-medium border border-gray-700">
                        <i className="fa-solid fa-satellite-dish mr-1"></i>
                        {game.publisher}
                      </span>
                      <span>•</span>
                      <span>Lançamento: {new Date(game.release_date).toLocaleDateString()}</span>
                    </div>

                    {isOwned && (
                      <div className="bg-emerald-600/90 text-white font-bold text-xs px-3 py-1.5 rounded-lg border border-emerald-400/50 shadow-lg flex items-center gap-1.5 ml-auto">
                        <i className="fa-solid fa-check text-xs"></i>
                        <span>Adquirido</span>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>

            <div className="p-8 grid grid-cols-1 lg:grid-cols-3 gap-8">
              <div className="lg:col-span-2 space-y-8">
                {/* Seção de Informação Relevante para o Usuário (destaque da mensagem do card) */}
                {effectiveRelevantInfo && (
                  <div
                    data-testid="relevant-info-section"
                    className="relative overflow-hidden rounded-2xl p-5 bg-gradient-to-r from-purple-950/40 via-brand-surface to-[#0f172a] border border-brand-purple/40 shadow-[0_0_30px_rgba(168,85,247,0.12)] space-y-2.5 transition-all duration-300"
                  >
                    <div className="flex items-center justify-between gap-3 flex-wrap">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-xl bg-brand-purple/20 border border-brand-purple/40 flex items-center justify-center text-brand-purpleLight text-sm shadow-[0_0_12px_rgba(168,85,247,0.3)]">
                          <i className="fa-solid fa-wand-magic-sparkles animate-pulse"></i>
                        </div>
                        <h4 className="font-display font-bold text-base text-white tracking-wide flex items-center gap-2">
                          Informações Relevantes para Você
                        </h4>
                      </div>

                      <span className="text-[11px] bg-brand-purple/30 text-purple-200 border border-brand-purple/40 px-2.5 py-0.5 rounded-full font-bold uppercase tracking-wider flex items-center gap-1.5 shadow-sm">
                        <i className="fa-solid fa-sparkles text-[9px] text-amber-300"></i>
                        Destaque do Curador MIST
                      </span>
                    </div>

                    <p className="text-sm font-medium text-gray-200 leading-relaxed pl-10">
                      {effectiveRelevantInfo}
                    </p>

                    {game.discount_percentage ? (
                      <div className="ml-10 pt-2 border-t border-purple-500/20 flex items-center gap-2 text-xs font-semibold text-emerald-400">
                        <i className="fa-solid fa-tag text-xs"></i>
                        <span>
                          Desconto ativo de {game.discount_percentage}% OFF na loja MIST. Economia garantida!
                        </span>
                      </div>
                    ) : null}
                  </div>
                )}

                {/* Visualizador de Capturas de Tela com Setas Inteligentes */}
                {screenshots.length > 0 && (
                  <div className="space-y-4">
                    <div className="aspect-video bg-black rounded-xl overflow-hidden border border-gray-800 relative flex items-center justify-center group select-none shadow-inner">
                      <img 
                        src={currentScreenshot} 
                        alt={`Captura de tela ${selectedScreenshotIndex + 1}`} 
                        className="w-full h-full object-contain transition-opacity duration-200"
                      />

                      {/* Seta para a esquerda inteligente: visível apenas se houver foto anterior */}
                      {hasPrevScreenshot && (
                        <button
                          type="button"
                          onClick={() => setSelectedScreenshotIndex(prev => Math.max(0, prev - 1))}
                          aria-label="Foto anterior"
                          className="absolute left-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-black/75 hover:bg-black text-white border border-white/20 flex items-center justify-center transition-all shadow-xl hover:scale-110 cursor-pointer z-10"
                        >
                          <i className="fa-solid fa-chevron-left text-sm pointer-events-none"></i>
                        </button>
                      )}

                      {/* Seta para a direita inteligente: visível apenas se houver próxima foto */}
                      {hasNextScreenshot && (
                        <button
                          type="button"
                          onClick={() => setSelectedScreenshotIndex(prev => Math.min(screenshots.length - 1, prev + 1))}
                          aria-label="Próxima foto"
                          className="absolute right-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-black/75 hover:bg-black text-white border border-white/20 flex items-center justify-center transition-all shadow-xl hover:scale-110 cursor-pointer z-10"
                        >
                          <i className="fa-solid fa-chevron-right text-sm pointer-events-none"></i>
                        </button>
                      )}

                      {/* Indicador numérico da foto */}
                      {screenshots.length > 1 && (
                        <div className="absolute bottom-3 right-3 bg-black/80 text-white text-[11px] font-semibold px-2.5 py-1 rounded-md border border-white/10 pointer-events-none z-10 backdrop-blur-sm">
                          {selectedScreenshotIndex + 1} / {screenshots.length}
                        </div>
                      )}
                    </div>

                    {/* Miniaturas de navegação */}
                    <div className="flex gap-4 overflow-x-auto pb-2 snap-x">
                      {screenshots.map((shot, idx) => (
                        <button 
                          key={idx}
                          type="button"
                          onClick={() => setSelectedScreenshotIndex(idx)}
                          className={`shrink-0 h-20 aspect-video rounded-lg overflow-hidden border-2 transition-all snap-start cursor-pointer ${
                            selectedScreenshotIndex === idx 
                              ? 'border-brand-purple ring-2 ring-brand-purple/40 scale-[1.02]' 
                              : 'border-transparent opacity-60 hover:opacity-100'
                          }`}
                        >
                          <img src={shot} alt={`Thumbnail ${idx + 1}`} className="w-full h-full object-cover" />
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Seção de Trailer */}
                <div>
                  <div className="flex items-center justify-between mb-4">
                    <h3 className="text-xl font-display font-bold text-white border-b border-gray-800 pb-2 flex items-center gap-2">
                      <i className="fa-solid fa-film text-red-400"></i>
                      <span>Trailer</span>
                    </h3>
                    {game?.trailer_url && (
                      <button
                        type="button"
                        onClick={() => setIsTrailerModalOpen(true)}
                        className="inline-flex items-center gap-2 px-4 py-2 bg-red-600/20 hover:bg-red-600/30 border border-red-600/40 text-red-300 rounded-xl text-sm font-semibold transition cursor-pointer"
                      >
                        <i className="fa-solid fa-circle-play text-xs"></i>
                        <span>Assistir Trailer</span>
                      </button>
                    )}
                  </div>
                  {game?.trailer_url ? (
                    <div className="aspect-video bg-black/60 rounded-xl flex items-center justify-center border border-gray-800 group cursor-pointer" onClick={() => setIsTrailerModalOpen(true)}>
                      <div className="flex flex-col items-center gap-3">
                        <div className="w-16 h-16 rounded-full bg-red-600/80 hover:bg-red-500 flex items-center justify-center transition-all shadow-lg shadow-red-950/40 group-hover:scale-110">
                          <i className="fa-solid fa-play text-2xl text-white ml-1"></i>
                        </div>
                        <p className="text-sm text-gray-400">Clique para assistir o trailer oficial</p>
                      </div>
                    </div>
                  ) : (
                    <div className="aspect-video bg-black/40 rounded-xl flex items-center justify-center border-2 border-dashed border-gray-800">
                      <p className="text-sm text-gray-500">Nenhum trailer disponível para este jogo</p>
                    </div>
                  )}
                </div>

                <div>
                  <h3 className="text-xl font-display font-bold text-white mb-4 border-b border-gray-800 pb-2">Sobre este jogo</h3>
                  <div className="prose prose-invert max-w-none text-gray-300 leading-relaxed">
                    <p>{game.description}</p>
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-4 flex-wrap gap-3">
                    <h3 className="text-xl font-display font-bold text-white border-b border-gray-800 pb-2 flex-1 min-w-[200px]">
                      Avaliações
                    </h3>
                    {isOwned && (
                      <button
                        type="button"
                        onClick={() => {
                          if (!isAuthenticated && !hasAuthToken) {
                            handleUnauthenticatedAction();
                          } else {
                            setIsReviewFormOpen(true);
                          }
                        }}
                        className="bg-brand-purple/20 border border-brand-purple text-brand-purple hover:bg-brand-purple/30 font-medium text-sm px-4 py-2 rounded-lg transition cursor-pointer whitespace-nowrap"
                      >
                        <i className="fa-solid fa-pen mr-1.5"></i>
                        {myReview ? 'Editar avaliação' : 'Escrever avaliação'}
                      </button>
                    )}
                  </div>
                  <ReviewsList
                    gameId={game.id}
                    currentUserId={currentUserId}
                    isAuthenticated={isAuthenticated || hasAuthToken}
                    onReviewsLoaded={handleReviewsLoaded}
                  />

                  {/* Capturas da Comunidade (Ticket N-05) */}
                  <ScreenshotsGallery
                    gameId={game.id}
                    gameTitle={game.title}
                    className="mt-8 pt-6 border-t border-gray-800"
                  />
                </div>
              </div>

              <div className="space-y-6">
                <div className="bg-brand-surface border border-gray-700 rounded-xl p-6 flex flex-col gap-4">
                  <div className="text-3xl font-display font-bold text-white mb-2">
                    {game.price > 0 ? `R$ ${game.price.toFixed(2)}` : 'Gratuito'}
                  </div>
                  
                  {/* Botão 1: Comprar agora (unitário imediato) ou Na Biblioteca */}
                  {isOwned ? (
                    <div className="w-full bg-emerald-600/30 border border-emerald-500/60 text-emerald-300 font-bold py-3.5 px-6 rounded-xl text-base flex items-center justify-center gap-2 select-none">
                      <i className="fa-solid fa-circle-check text-base text-emerald-400"></i>
                      <span>Na Biblioteca</span>
                    </div>
                  ) : (
                    <button 
                      type="button"
                      onClick={() => {
                        if (!isAuthenticated && !hasAuthToken) {
                          handleUnauthenticatedAction();
                        } else {
                          onBuy(game.id, game.price, game.title);
                        }
                      }}
                      className="w-full bg-brand-green hover:bg-emerald-600 text-white font-bold py-3.5 px-6 rounded-xl text-base transition flex items-center justify-center gap-2 shadow-lg shadow-emerald-900/20 cursor-pointer"
                    >
                      <i className="fa-solid fa-bolt text-sm"></i>
                      <span>Comprar agora</span>
                    </button>
                  )}

                  {/* Botão 2: Logo de Carrinho (Toggle Adicionar / No carrinho) */}
                  {!isOwned && (
                    <button
                      type="button"
                      onClick={handleToggleCart}
                      className={`w-full py-3 px-6 rounded-xl transition-all duration-200 flex items-center justify-center gap-2 font-bold cursor-pointer border ${
                        inCart
                          ? 'bg-emerald-500/20 border-emerald-500 text-emerald-300 hover:bg-emerald-500/30'
                          : 'bg-brand-purple/20 border-brand-purple text-white hover:bg-brand-purple/30'
                      }`}
                    >
                      {inCart ? (
                        <>
                          <i className="fa-solid fa-check text-emerald-400"></i>
                          <span>No carrinho</span>
                        </>
                      ) : (
                        <>
                          <i className="fa-solid fa-cart-plus text-brand-purple"></i>
                          <span>Adicionar ao carrinho</span>
                        </>
                      )}
                    </button>
                  )}

                  {/* Botão 3: Lista de Desejos Suave e Sem Flickering */}
                  <button 
                    type="button"
                    onClick={handleWishlistToggle}
                    className={`w-full border py-2.5 px-6 rounded-xl transition-all duration-200 flex items-center justify-center gap-2 font-medium cursor-pointer ${
                      inWishlist 
                        ? 'bg-brand-purple/20 border-brand-purple text-brand-purple hover:bg-brand-purple/30' 
                        : 'bg-brand-surface border-gray-600 text-white hover:border-brand-purple hover:bg-brand-purple/10'
                    }`}
                  >
                    <i className={`${inWishlist ? "fa-solid fa-heart" : "fa-regular fa-heart"} transition-transform duration-200 ${wishlistLoading ? 'animate-pulse' : ''}`}></i>
                    <span>{inWishlist ? 'Na Lista de Desejos' : 'Lista de Desejos'}</span>
                  </button>
                </div>

                <div className="bg-brand-surface border border-gray-700 rounded-xl p-6">
                  <h4 className="text-sm font-bold text-gray-400 uppercase tracking-wider mb-4">Detalhes</h4>
                  <ul className="space-y-3 text-sm">
                    <li className="flex justify-between">
                      <span className="text-gray-400">Categoria</span>
                      <span className="text-white font-medium">{game.category}</span>
                    </li>
                    <li className="flex justify-between items-center">
                      <span className="text-gray-400">Aprovação</span>
                      {game.reviews_count > 0 ? (
                        <span className="text-brand-purple font-medium flex items-center gap-1 text-right">
                          <i className="fa-solid fa-thumbs-up text-xs"></i>
                          {game.approval_label}
                        </span>
                      ) : (
                        <span className="text-gray-500 text-xs italic">Sem avaliações</span>
                      )}
                    </li>
                    <li className="flex justify-between">
                      <span className="text-gray-400">Avaliações</span>
                      <span className="text-white font-medium">{game.reviews_count}</span>
                    </li>
                  </ul>
                </div>

                {game.tags && game.tags.length > 0 && (
                  <div className="bg-brand-surface border border-gray-700 rounded-xl p-6">
                    <h4 className="text-sm font-bold text-gray-400 uppercase tracking-wider mb-4">Gêneros</h4>
                    <div className="flex flex-wrap gap-2">
                      {game.tags.map(tag => (
                        <span key={tag} className="bg-brand-purple/20 text-brand-purple px-3 py-1 rounded-full text-sm font-medium border border-brand-purple/30">
                          {tag}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </>
        ) : null}
      </div>

      {game && (
        <ReviewFormModal
          gameId={game.id}
          gameTitle={game.title}
          isOpen={isReviewFormOpen}
          existingReview={myReview}
          onClose={() => setIsReviewFormOpen(false)}
          onSubmitted={handleReviewSubmitted}
        />
      )}

      {game && (
        <GameTrailerModal
          trailerUrl={game.trailer_url || null}
          gameTitle={game.title}
          isOpen={isTrailerModalOpen}
          onClose={() => setIsTrailerModalOpen(false)}
        />
      )}
    </div>
  );
};

export const GameDetailModal = React.memo(GameDetailModalComponent);
