export type HarvestView = 'stock' | 'sales' | 'stages';

export function resolveHarvestView(value: string | string[] | undefined): HarvestView {
  return value === 'sales' || value === 'stages' ? value : 'stock';
}
