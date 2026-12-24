// Kept apart from markets.ts so that the page can use it without loading the pricing.
import { norm } from '../contract-rules';
export const teamKey = (name: string) => norm(name).replace(/ /g, '-');
