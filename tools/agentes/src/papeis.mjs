import { readFileSync } from 'node:fs';

export const ORG = 'Proviziona';
export const REPO = 'proviziona';
export const PAPEIS = ['docs', 'testes', 'dev', 'revisao', 'acessibilidade', 'seguranca', 'manutenibilidade'];

export function lerManifesto(papel) {
  if (!PAPEIS.includes(papel)) {
    throw new Error(`Papel desconhecido: ${papel}. Use um destes: ${PAPEIS.join(', ')}.`);
  }
  return JSON.parse(readFileSync(new URL(`../manifestos/${papel}.json`, import.meta.url), 'utf8'));
}
