const FORMATO_DATA = /^\d{4}-\d{2}-\d{2}$/;

/** Aceita só AAAA-MM-DD de um dia que existe. */
export function dataEhValida(data: string): boolean {
  if (!FORMATO_DATA.test(data)) {
    return false;
  }

  const [ano, mes, dia] = data.split('-').map(Number);
  const dataUtc = new Date(Date.UTC(ano!, mes! - 1, dia!));

  return (
    dataUtc.getUTCFullYear() === ano &&
    dataUtc.getUTCMonth() === mes! - 1 &&
    dataUtc.getUTCDate() === dia
  );
}
