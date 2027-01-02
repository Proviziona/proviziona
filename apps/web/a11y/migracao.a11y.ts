import { expect, test } from '@playwright/test';

test('migra os dados da versão 1 no navegador, sem usar a rede', async ({
  page,
  baseURL,
}) => {
  // Uma página da mesma origem, sem o app, para criar o banco antigo.
  await page.route('**/banco-antigo', (rota) =>
    rota.fulfill({ contentType: 'text/html', body: '<p>Vazio</p>' }),
  );
  await page.goto('/banco-antigo');
  await page.evaluate(
    () =>
      new Promise<void>((resolve, reject) => {
        const requisicao = indexedDB.open('proviziona-local', 1);
        requisicao.onupgradeneeded = () => {
          const store = requisicao.result.createObjectStore(
            'provisionamentos',
            { keyPath: 'id' },
          );
          store.put({
            id: '0b1c6a52-6f0e-4c3e-9a57-0d8b8f3f1a01',
            nome: 'IPVA',
            valorAlvoCentavos: 150_000,
            dataAlvo: '2027-01-15',
            criadoEm: '2026-08-02T12:00:00.123Z',
          });
          store.put({
            id: '5d2f7c10-3b7a-4e0b-8c55-7a1e2b9c4d02',
            nome: 'Seguro',
            valorAlvoCentavos: 80_001,
            dataAlvo: '2028-02-29',
            criadoEm: '2026-08-01T12:00:00.000Z',
          });
        };
        requisicao.onsuccess = () => {
          requisicao.result.close();
          resolve();
        };
        requisicao.onerror = () => reject(requisicao.error);
      }),
  );

  await page.goto('/');
  const itens = page.getByRole('listitem');
  const conferirAntigos = async () => {
    const ipva = itens.filter({ hasText: 'IPVA' });
    await expect(ipva).toContainText('15 de janeiro de 2027');
    await expect(ipva).toContainText(/R\$\s1\.500,00/);
    const seguro = itens.filter({ hasText: 'Seguro' });
    await expect(seguro).toContainText('29 de fevereiro de 2028');
    await expect(seguro).toContainText(/R\$\s800,01/);
  };
  await expect(itens).toHaveCount(2);
  await conferirAntigos();
  expect(
    await page.evaluate(async () => {
      const bancos = await indexedDB.databases();
      return bancos.find(({ name }) => name === 'proviziona-local')?.version;
    }),
  ).toBeGreaterThan(1);

  const requisicoes: string[] = [];
  page.on('request', (requisicao) => requisicoes.push(requisicao.url()));
  await page.getByRole('button', { name: 'Novo plano' }).click();
  await page.getByLabel('Nome').fill('Viagem');
  await page.getByLabel('Valor alvo').fill('250,00');
  await page.getByLabel('Data alvo').fill('2027-07-01');
  await page.getByRole('button', { name: 'Criar plano' }).click();
  await expect(itens).toHaveCount(3);
  expect(requisicoes).toEqual([]);

  await page.reload();
  await expect(itens).toHaveCount(3);
  await conferirAntigos();
  // Ao recarregar, só os arquivos do próprio app são pedidos.
  expect(requisicoes.filter((url) => !url.startsWith(baseURL!))).toEqual([]);
});
