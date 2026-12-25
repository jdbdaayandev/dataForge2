import { invoke } from '@tauri-apps/api/core';
export interface ComparisonEndpoint { connectionId: string; database: string }
export interface ComparisonInput { source: ComparisonEndpoint; target: ComparisonEndpoint }
export interface ComparisonInventory extends ComparisonInput {
  sourceOnly: string[];
  targetOnly: string[];
  common: string[];
  executable: false;
}
export function loadComparisonInventory(input: ComparisonInput): Promise<ComparisonInventory> {
  return invoke<ComparisonInventory>('comparison_inventory', { input });
}
