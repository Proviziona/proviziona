const moeda = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
});

const data = new Intl.DateTimeFormat('pt-BR', {
  dateStyle: 'long',
  timeZone: 'UTC',
});

export function formatarMoeda(centavos: number): string {
  return moeda.format(centavos / 100);
}

/** Recebe AAAA-MM-DD e devolve, por exemplo, "15 de janeiro de 2027". */
export function formatarData(dataAlvo: string): string {
  return data.format(new Date(`${dataAlvo}T00:00:00Z`));
}

/** Dia de hoje no fuso do dispositivo, em AAAA-MM-DD. */
export function hojeNoDispositivo(): string {
  const agora = new Date();
  const mes = String(agora.getMonth() + 1).padStart(2, '0');
  const dia = String(agora.getDate()).padStart(2, '0');
  return `${agora.getFullYear()}-${mes}-${dia}`;
}
