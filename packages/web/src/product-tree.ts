import type { Product } from './types';

export function getLeafDescendants(products: Product[], parentId: string): Product[] {
  const childrenByParent = new Map<string, Product[]>();
  for (const product of products) {
    if (!product.parent_id) continue;
    const siblings = childrenByParent.get(product.parent_id) ?? [];
    siblings.push(product);
    childrenByParent.set(product.parent_id, siblings);
  }

  const leaves: Product[] = [];
  const visited = new Set<string>();

  function visit(productId: string) {
    if (visited.has(productId)) return;
    visited.add(productId);

    const children = childrenByParent.get(productId) ?? [];
    for (const child of children) {
      if (childrenByParent.has(child.id)) visit(child.id);
      else leaves.push(child);
    }
  }

  visit(parentId);
  return leaves.sort((a, b) => a.id.localeCompare(b.id));
}

export function getProductFilterIds(products: Product[], productId: string | null): string[] {
  if (!productId) return [];
  const descendants = getLeafDescendants(products, productId);
  return descendants.length > 0 ? descendants.map((product) => product.id) : [productId];
}
