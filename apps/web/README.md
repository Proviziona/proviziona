# Aplicativo

Aplicativo web local e offline do Proviziona. O cadastro e a consulta de
provisionamentos usam apenas o armazenamento do próprio dispositivo; nenhuma
conexão com o servidor é necessária.

## Modelo de acesso

O aplicativo local é gratuito e completo. Conta, sincronização e uso em
múltiplos dispositivos são opcionais: dependem de um plano pago na nuvem oficial
e são gratuitos no self-host. Os níveis e limites dos planos ainda serão
definidos.

Ao cancelar o plano, o usuário perde somente os serviços de nuvem. Seus dados
locais e todas as funções locais permanecem disponíveis integralmente.

## Desenvolvimento

Todos os comandos devem ser executados em container:

```sh
docker run --rm -v "${PWD}/apps/web:/app" -w /app node:22-alpine npm ci
docker run --rm -v "${PWD}/apps/web:/app" -w /app node:22-alpine npm run check
```

`npm run check` executa lint, verificação de tipos, testes e build.

O projeto instala duas versões do TypeScript: `@typescript/native` é o TypeScript 7
e fornece o comando `tsc`; `typescript` é a versão 6, usada só pelo
`typescript-eslint`, que ainda não aceita a 7 como pacote principal. Quando
aceitar, basta voltar a uma única dependência `typescript`.

## Persistência

No navegador, os dados ficam no IndexedDB, no banco `proviziona-local`. A
interface de repositório fica separada do domínio para permitir substituir a
implementação sem alterar as regras da aplicação.

Para a futura distribuição nativa com Capacitor, deve ser criado um adaptador
da mesma interface `ProvisionamentoRepository` usando SQLite. Essa integração
ainda não existe: não há fallback silencioso, sincronização ou simulação de
SQLite nesta versão.
