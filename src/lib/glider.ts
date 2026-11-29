export const frames = [
  { id: 'halo', name: 'Halo', price: 60 },
  { id: 'orbit', name: 'Orbit', price: 120 },
  { id: 'prism', name: 'Prism', price: 180 },
] as const;

export interface Wallet {
  balance: number;
  owned: string[];
  best: number;
  run: string | null;
  reward: number | null;
  score: number | null;
}
export type GameAction = 'wallet' | 'start' | 'finish' | 'equip';
export function nextGate(course: number) { return (course * 73 + 41) % 9973; }
export function gateCenter(course: number) { return 24 + course % 53; }
export function steer(y: number, up: boolean) { return Math.max(2, Math.min(98, y + (up ? -3 : 3))); }
export function challenge(body: string) {
  const match = /^Glider · Побей мой рекорд: (\d{1,2}) арок · Трасса (\d{1,4})$/.exec(body);
  if (match && +match[1] <= 30 && +match[2] < 9973) return { target: +match[1], seed: +match[2] };
}
