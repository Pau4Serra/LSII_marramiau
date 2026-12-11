import { Category } from '../types/category';
import './CategoryFilter.css';

interface CategoryFilterProps {
  categories: Category[];
  selected: string | null;
  onSelect: (category: string | null) => void;
}

/**
 * Botons en forma de pastilla per filtrar els vídeos per categoria.
 * Només se'n pot seleccionar una; tornar a clicar la seleccionada la desmarca.
 */
export const CategoryFilter = ({ categories, selected, onSelect }: CategoryFilterProps) => {
  if (categories.length === 0) return null;

  return (
    <div className="category-filter" role="group" aria-label="Filter videos by category">
      {categories.map((category) => {
        const isSelected = category.code === selected;
        return (
          <button
            key={category.code}
            type="button"
            className={`category-pill${isSelected ? ' category-pill--selected' : ''}`}
            aria-pressed={isSelected}
            onClick={() => onSelect(isSelected ? null : category.code)}
          >
            {category.label}
          </button>
        );
      })}
    </div>
  );
};

export default CategoryFilter;
