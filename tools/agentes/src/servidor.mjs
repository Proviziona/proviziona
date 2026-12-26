import { criarServidor } from './criar.mjs';

const porta = 8765;
criarServidor({ dir: '/chaves', porta }).listen(porta, '0.0.0.0', () => {
  console.log(`Abra http://localhost:${porta} no navegador. Ctrl+C encerra.`);
});
