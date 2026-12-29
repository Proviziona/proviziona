import type { Apresentacao } from '../application/apresentacao';

const CHAVE = 'proviziona:apresentacao-vista';

// O navegador pode bloquear o localStorage. Sem ele, a apresentação só volta a
// aparecer.
export class ApresentacaoLocal implements Apresentacao {
  foiVista(): boolean {
    try {
      return localStorage.getItem(CHAVE) !== null;
    } catch {
      return false;
    }
  }

  registrarVista(): void {
    try {
      localStorage.setItem(CHAVE, '1');
    } catch {
      // Nada a fazer: o app funciona sem o registro.
    }
  }
}
