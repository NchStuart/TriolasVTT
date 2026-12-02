import type { Sheet } from './protocol';

export const denominations = { cp: 'PC', sp: 'PP', ep: 'PE', gp: 'PO', pp: 'PL' };
export type Denomination = keyof typeof denominations;
export type CreatureSize = 'tiny' | 'small' | 'medium' | 'large' | 'huge' | 'gargantuan';
export const creatureSizes: Record<CreatureSize, string> = {
  tiny: 'Minúsculo', small: 'Pequeno', medium: 'Médio', large: 'Grande', huge: 'Enorme', gargantuan: 'Colossal',
};
export function startingSizes(species: string): ('small' | 'medium')[] {
  const key = species.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
  if (/^(gnomo|gnome|pequenino|halfling)$/.test(key)) return ['small'];
  if (/^(humano|human|tiferino|tiefling|aasimar)$/.test(key)) return ['small', 'medium'];
  return ['medium'];
}
export interface ItemSpec { name: string; grams: number; coin?: Denomination }
export interface ItemStack extends ItemSpec { id: string; quantity: number }
export interface GroundItem extends ItemStack { scene: string; x: number; y: number }
export type InventoryAction = 'take' | 'drop' | 'give' | 'equip' | 'push' | 'drag' | 'lift' | 'release';
export interface InventoryRequest {
  id: string; token: string; action: InventoryAction; item: string; quantity: number; recipient?: string;
}
export const inventoryActions: Record<InventoryAction, string> = {
  take: 'Pegar', drop: 'Largar', give: 'Entregar', equip: 'Equipar ou desequipar', push: 'Empurrar', drag: 'Arrastar', lift: 'Levantar', release: 'Soltar carga',
};
export const groundInteractionFeet = 10;

export const itemWeights: Record<string, number> = {
  Adaga: 500, Clava: 1000, Cajado: 2000, Lança: 1500, Maça: 2000, Machadinha: 1000,
  'Arco curto': 1000, 'Besta leve': 2500, 'Espada curta': 1000, Cimitarra: 1500, Rapieira: 1000,
  'Espada longa': 1500, 'Machado de batalha': 2000, 'Martelo de guerra': 1000, 'Espada grande': 3000, 'Machado grande': 3000, 'Arco longo': 1000,
  Acolchoada: 4000, Couro: 5000, 'Couro batido': 6500, 'Gibão de peles': 6000, 'Camisão de malha': 10000,
  Brunea: 22000, Peitoral: 10000, 'Meia armadura': 20000, 'Cota de anéis': 20000, 'Cota de malha': 27000,
  'Cota de talas': 30000, Placas: 32000, Escudo: 3000, Mochila: 2500, Tocha: 500, Ração: 1000,
  'Corda (15 m)': 2500, Cobertor: 2500, Cantil: 1000,
};
export const startingPack = [
  { name: 'Mochila', quantity: 1 }, { name: 'Tocha', quantity: 5 }, { name: 'Ração', quantity: 5 },
  { name: 'Corda (15 m)', quantity: 1 }, { name: 'Cobertor', quantity: 1 }, { name: 'Cantil', quantity: 1 },
];
export const starterItems = (armor: string, weapon: string, shield: boolean, pack: boolean) =>
  [...[armor, weapon, shield ? 'Escudo' : ''].map(name => ({ name, quantity: 1 })), ...(pack ? startingPack : [])]
    .filter(entry => Object.hasOwn(itemWeights, entry.name)).map(entry => ({ ...entry, grams: itemWeights[entry.name] }));
export const isCoin = (value: unknown): value is Denomination => typeof value === 'string' && Object.hasOwn(denominations, value);
export const coinStack = (coin: Denomination, quantity: number): ItemStack =>
  ({ id: 'coin:' + coin, name: denominations[coin], grams: 10, quantity, coin });
export const carriedStacks = (sheet: Pick<Sheet, 'inventory' | 'details'>): ItemStack[] => [
  ...(sheet.inventory ?? []),
  ...(Object.keys(denominations) as Denomination[]).map(coin => coinStack(coin, sheet.details?.counters[coin] ?? 0)).filter(stack => stack.quantity > 0),
];
export const carriedGrams = (sheet: Pick<Sheet, 'inventory' | 'details'>) => carriedStacks(sheet).reduce((sum, stack) => sum + stack.grams * stack.quantity, 0);

const rates: [number, number][] = [[3500, 7000], [7000, 13500], [7000, 13500], [13500, 27000], [27000, 54500], [54500, 109000]];
export function loadLimits(sheet: Pick<Sheet, 'species' | 'size' | 'scores'>, carryingBonus = 0) {
  const inferred = /^(gnomo|gnome|pequenino|halfling)$/i.test(sheet.species) ? 'small' : 'medium';
  const sizes = Object.keys(creatureSizes);
  const size = sizes.indexOf(sheet.size ?? inferred);
  const larger = /^(golias|goliath)$/i.test(sheet.species) ? 1 : 0;
  const index = Math.min(rates.length - 1, Math.max(0, size) + larger + carryingBonus);
  const [carry, manipulate] = rates[index];
  return { carry: carry * sheet.scores[0], manipulate: manipulate * sheet.scores[0] };
}
export function loadSpeed(sheet: Sheet, enforced: boolean, handledGrams = 0, carryingBonus = 0): number {
  if (!enforced) return sheet.speed;
  const limits = loadLimits(sheet, carryingBonus);
  const carried = carriedGrams(sheet);
  if (carried > limits.carry || handledGrams > limits.manipulate) return 0;
  return handledGrams > limits.carry ? Math.min(sheet.speed, 5) : sheet.speed;
}
