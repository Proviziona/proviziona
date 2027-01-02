# Roteiro inicial

O roteiro descreve ordem, não datas.

A **primeira versão** sai para Android e navegador. O aplicativo Android vem do MVP local (etapa 2). O navegador depende do servidor e de contas (etapa 3) e é usado com o self-host ou com a nuvem oficial (etapas 5 e 6). O desktop vem depois. Decisão de 27/12/2026, registrada na [#138](https://github.com/Proviziona/proviziona/issues/138).

## 1. Fundação

- organizar o monorepo conforme a [estrutura de pastas](architecture.md#estrutura-de-pastas);
- definir modelo de provisionamentos, ciclos e movimentações;
- criar scaffold do aplicativo;
- incorporar o Elavora API Skeleton ao servidor;
- configurar testes e integração contínua.

## 2. MVP local

- entregar o aplicativo Android, que guarda os dados no próprio celular;
- manter o aplicativo local gratuito e completo;
- garantir que todas as funções do MVP operem sem conta e sem conexão com servidor;
- cadastrar e editar provisionamentos;
- criar ciclos recorrentes;
- registrar aportes e retiradas;
- calcular valores recomendados;
- persistir tudo em SQLite;
- exportar e importar os dados.

## 3. Navegador

- usar o app pelo navegador, somente online e sem guardar dados financeiros nele;
- exigir conta e servidor, que lê e grava os dados;
- cobrar o uso na nuvem oficial e manter grátis no self-host;
- exportar os dados pelo navegador a qualquer momento.

## 4. Sincronização

- disponibilizar conta, sincronização e múltiplos dispositivos somente por opt-in, com plano pago na nuvem oficial e sem custo no self-host;
- usar UUID em todo registro e um log de mudanças por dispositivo, trocado pelo servidor;
- adotar CRDT somente se surgirem conflitos reais que o log não resolva;
- preservar o funcionamento local quando a sincronização estiver desativada ou indisponível;
- garantir que o cancelamento preserve integralmente os dados e o uso locais;
- definir e versionar o protocolo;
- autenticar contas e dispositivos;
- implementar operações idempotentes;
- testar conflitos e uso prolongado offline.

## 5. Self-host

- publicar imagens de contêiner;
- fornecer `docker compose up -d`;
- documentar instalação, atualização, backup e restauração;
- permitir configurar no aplicativo a URL do servidor;
- manter o self-host gratuito, com a mesma API da nuvem oficial e com o MCP.

## 6. Proviziona Cloud

- operar o mesmo servidor do self-host;
- automatizar infraestrutura, backups e atualizações;
- cobrar pelo que depende do servidor: uso pelo navegador, sincronização, orçamento compartilhado, MCP e Open Finance;
- definir níveis e limites dos planos pagos;
- manter o aplicativo local completo e gratuito;
- remover apenas os serviços de nuvem após o cancelamento, preservando dados e uso locais;
- manter a consulta e a exportação por 90 dias para quem cancela e usa só o navegador.

## Sem ordem definida

- aplicativos de desktop para Windows e Linux;
- aplicativo para iOS;
- orçamento compartilhado entre pessoas;
- servidor MCP para conectar assistentes de IA ao orçamento, na nuvem oficial e no self-host;
- importação de transações via Open Finance.

Itens podem mudar conforme o uso real mostrar prioridades melhores.
