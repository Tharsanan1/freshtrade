import type { Product } from '../types';
import { getLeafDescendants } from '../product-tree';

type Props = {
  products: Product[];
  parentId: string;
  selected: string[];
  onChange: (ids: string[]) => void;
  controlId?: string;
  ariaDescribedBy?: string;
  ariaInvalid?: boolean;
};

export default function VarietySelector({
  products,
  parentId,
  selected,
  onChange,
  controlId,
  ariaDescribedBy,
  ariaInvalid,
}: Props) {
  if (!parentId) return null;

  const leafDescendants = getLeafDescendants(products, parentId);
  if (leafDescendants.length === 0) return null;

  // Also include the parent itself if it has no children (flat product)
  // but getLeafDescendants already handles that via children check

  function toggle(id: string) {
    if (selected.includes(id)) {
      onChange(selected.filter((s) => s !== id));
    } else {
      onChange([...selected, id]);
    }
  }

  return (
    <div className="form-group">
      <span id={controlId ? `${controlId}-label` : undefined} className="segmented-control-label">
        Acceptable varieties
      </span>
      <div
        id={controlId}
        className="variety-checklist"
        role="group"
        aria-labelledby={controlId ? `${controlId}-label` : undefined}
        aria-describedby={ariaDescribedBy}
        aria-invalid={ariaInvalid || undefined}
        tabIndex={-1}
      >
        {leafDescendants.map((product) => (
          <label key={product.id} className="variety-checkbox-label">
            <input
              type="checkbox"
              checked={selected.includes(product.id)}
              onChange={() => toggle(product.id)}
            />
            <span className="variety-checkbox-text">
              {product.name_en}
              {product.name_si && <span className="variety-local-name"> ({product.name_si})</span>}
            </span>
          </label>
        ))}
      </div>
      {selected.length === 0 && leafDescendants.length > 0 && (
        <span className="field-hint">Select at least one variety</span>
      )}
    </div>
  );
}
