import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { CategoryFilter } from './CategoryFilter';

const mockCategories = [
  { category: 'RPG', count: 5 },
  { category: 'Ação', count: 3 },
  { category: 'Terror', count: 2 },
];

describe('CategoryFilter Component (Phase 3 — TDD Cycle 3: CAT-FE-01 a CAT-FE-05)', () => {
  it('CAT-FE-01: deve renderizar o chip "Todos" com o total de jogos e cada categoria com sua contagem', () => {
    render(<CategoryFilter categories={mockCategories} selected={null} onSelect={vi.fn()} />);

    // Chip "Todos" com o total de jogos (5 + 3 + 2 = 10)
    const todosChip = screen.getByTestId('category-chip-todos');
    expect(todosChip).toBeInTheDocument();
    expect(todosChip).toHaveTextContent('Todos');
    expect(todosChip).toHaveTextContent('10');

    // Cada categoria renderizada com sua contagem
    const rpgChip = screen.getByTestId('category-chip-RPG');
    expect(rpgChip).toBeInTheDocument();
    expect(rpgChip).toHaveTextContent('RPG');
    expect(rpgChip).toHaveTextContent('5');

    const acaoChip = screen.getByTestId('category-chip-Ação');
    expect(acaoChip).toBeInTheDocument();
    expect(acaoChip).toHaveTextContent('Ação');
    expect(acaoChip).toHaveTextContent('3');

    const terrorChip = screen.getByTestId('category-chip-Terror');
    expect(terrorChip).toBeInTheDocument();
    expect(terrorChip).toHaveTextContent('Terror');
    expect(terrorChip).toHaveTextContent('2');
  });

  it('CAT-FE-02: deve destacar a categoria selecionada (aria-pressed=true) e não destacar as demais', () => {
    render(<CategoryFilter categories={mockCategories} selected="RPG" onSelect={vi.fn()} />);

    expect(screen.getByTestId('category-chip-RPG')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('category-chip-Ação')).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByTestId('category-chip-Terror')).toHaveAttribute('aria-pressed', 'false');
    // Com uma categoria ativa, o chip "Todos" não está selecionado
    expect(screen.getByTestId('category-chip-todos')).toHaveAttribute('aria-pressed', 'false');
  });

  it('CAT-FE-02b: sem categoria selecionada, o chip "Todos" deve estar destacado (aria-pressed=true)', () => {
    render(<CategoryFilter categories={mockCategories} selected={null} onSelect={vi.fn()} />);

    expect(screen.getByTestId('category-chip-todos')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('category-chip-RPG')).toHaveAttribute('aria-pressed', 'false');
  });

  it('CAT-FE-03: deve chamar onSelect com a categoria ao clicar em um chip de categoria', () => {
    const onSelect = vi.fn();
    render(<CategoryFilter categories={mockCategories} selected={null} onSelect={onSelect} />);

    fireEvent.click(screen.getByTestId('category-chip-Terror'));

    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onSelect).toHaveBeenCalledWith('Terror');
  });

  it('CAT-FE-04: deve chamar onSelect(null) ao clicar no chip "Todos"', () => {
    const onSelect = vi.fn();
    render(<CategoryFilter categories={mockCategories} selected="RPG" onSelect={onSelect} />);

    fireEvent.click(screen.getByTestId('category-chip-todos'));

    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onSelect).toHaveBeenCalledWith(null);
  });

  it('CAT-FE-05: deve chamar onSelect(null) ao clicar novamente na categoria já ativa (deseleciona)', () => {
    const onSelect = vi.fn();
    render(<CategoryFilter categories={mockCategories} selected="Ação" onSelect={onSelect} />);

    fireEvent.click(screen.getByTestId('category-chip-Ação'));

    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onSelect).toHaveBeenCalledWith(null);
  });
});
