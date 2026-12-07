import { readFileSync } from 'node:fs';

const load = (name) => JSON.parse(readFileSync(new URL(`../fixtures/${name}.json`, import.meta.url), 'utf8'));

export const portland = load('grid-portland');
export const plano = load('suburb-plano');
