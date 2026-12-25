export type HelmetId = 'auto' | 'race' | 'mx' | 'retro' | 'open'; export type SuitId = 'auto' | 'leather' | 'mx' | 'street' | 'touring';
export interface Outfit { helmet: HelmetId; suit: SuitId; helmetC1: string; helmetC2: string; visor: string; c1: string; c2: string; gloves: string; boots: string; number: string; name: string; protector: boolean; }
export const defaultOutfit = (): Outfit => ({ helmet: 'auto', suit: 'auto', helmetC1: '#f1efe9', helmetC2: '#d7261e', visor: '#1b1e24', c1: '#1c1f25', c2: '#d7261e', gloves: '#17181b', boots: '#e9e7e1', number: '27', name: 'RIDER', protector: true });
export const HELMETS: [HelmetId, string][] = [['auto', 'Match the bike'], ['race', 'Full-face race'], ['mx', 'Motocross with goggles'], ['retro', 'Retro bubble visor'], ['open', 'Open face']];
export const SUITS: [SuitId, string][] = [['auto', 'Match the bike'], ['leather', 'Race leathers'], ['mx', 'Motocross kit'], ['street', 'Jacket and jeans'], ['touring', 'Touring textile']];
