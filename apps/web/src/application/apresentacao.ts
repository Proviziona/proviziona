/** Lembra se a tela inicial já foi vista neste dispositivo. */
export interface Apresentacao {
  foiVista(): boolean;
  registrarVista(): void;
}
