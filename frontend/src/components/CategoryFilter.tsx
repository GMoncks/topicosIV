import React from 'react';

export interface GameCategoryCount {
  category: string;
  count: number;
}

export interface CategoryFilterProps {
  categories: GameCategoryCount[];
  selected: string | null;
  onSelect: (category: string | null) => void;
}

/**
 * Barra de filtro por categoria da Loja (Phase 3 — TDD Cycle 3).
 *
 * Renderiza um chip "Todos" (com o total de jogos do catálogo) seguido de um
 * chip por categoria (com a contagem de jogos de cada uma). Clicar em um chip
 * de categoria seleciona o filtro; clicar novamente na categoria ativa (ou no
 * chip "Todos") limpa o filtro.
 */
export const CategoryFilter: React.FC<CategoryFilterProps> = ({
  categories,
  selected,
  onSelect,
}) => {
  const totalCount = categories.reduce((sum, item) => sum + item.count, 0);

  const chipBase =
    'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer focus:outline-none focus:ring-2 focus:ring-brand-purple/60';
  const chipActive =
    'bg-brand-purple text-white shadow-[0_0_12px_rgba(160,32,240,0.4)]';
  const chipInactive =
    'bg-brand-surface border border-gray-700 text-gray-400 hover:text-white hover:border-brand-purple';

  const handleCategoryClick = (category: string) => {
    // Clicar na categoria já ativa deseleciona (volta para "Todos")
    onSelect(selected === category ? null : category);
  };

  return (
    <div
      className="flex flex-wrap items-center gap-2"
      role="group"
      aria-label="Filtrar jogos por categoria"
    >
      <button
        type="button"
        data-testid="category-chip-todos"
        aria-pressed={selected === null}
        onClick={() => onSelect(null)}
        className={`${chipBase} ${selected === null ? chipActive : chipInactive}`}
      >
        <span>Todos</span>
        <span
          className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
            selected === null ? 'bg-white/20 text-white' : 'bg-gray-800 text-gray-300'
          }`}
        >
          {totalCount}
        </span>
      </button>

      {categories.map(({ category, count }) => {
        const isActive = selected === category;
        return (
          <button
            key={category}
            type="button"
            data-testid={`category-chip-${category}`}
            aria-pressed={isActive}
            onClick={() => handleCategoryClick(category)}
            className={`${chipBase} ${isActive ? chipActive : chipInactive}`}
          >
            <span>{category}</span>
            <span
              className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                isActive ? 'bg-white/20 text-white' : 'bg-gray-800 text-gray-300'
              }`}
            >
              {count}
            </span>
          </button>
        );
      })}
    </div>
  );
};
