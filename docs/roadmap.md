# Roteiro inicial

O roteiro descreve ordem, não datas.

## 1. Fundação

- organizar o monorepo conforme a [estrutura de pastas](architecture.md#estrutura-de-pastas);
- definir modelo de provisionamentos, ciclos e movimentações;
- criar scaffold do aplicativo;
- incorporar o Elavora API Skeleton ao servidor;
- configurar testes e integração contínua.

## 2. MVP local

- guardar os dados somente nos aplicativos de celular (Android) e desktop (Windows e Linux); a ordem entre eles ainda será definida;
- manter o aplicativo local gratuito e completo;
- garantir que todas as funções do MVP operem sem conta e sem conexão com servidor;
- cadastrar e editar provisionamentos;
- criar ciclos recorrentes;
- registrar aportes e retiradas;
- calcular valores recomendados;
- persistir tudo em SQLite;
- exportar e importar os dados.

## 3. Sincronização

- disponibilizar conta, sincronização e múltiplos dispositivos somente por opt-in, com plano pago na nuvem oficial e sem custo no self-host;
- usar UUID em todo registro e um log de mudanças por dispositivo, trocado pelo servidor;
- adotar CRDT somente se surgirem conflitos reais que o log não resolva;
- preservar o funcionamento local quando a sincronização estiver desativada ou indisponível;
- garantir que o cancelamento preserve integralmente os dados e o uso locais;
- definir e versionar o protocolo;
- autenticar contas e dispositivos;
- implementar operações idempotentes;
- testar conflitos e uso prolongado offline.

## 4. Self-host

- publicar imagens de contêiner;
- fornecer `docker compose up -d`;
- documentar instalação, atualização, backup e restauração;
- permitir configurar no aplicativo a URL do servidor;
- manter o self-host gratuito, com a mesma API da nuvem oficial e com o MCP.

## 5. Proviziona Cloud

- operar o mesmo servidor do self-host;
- automatizar infraestrutura, backups e atualizações;
- cobrar pelo que depende do servidor: sincronização, orçamento compartilhado, MCP e Open Finance;
- definir níveis e limites dos planos pagos;
- manter o aplicativo local completo e gratuito;
- remover apenas os serviços de nuvem após o cancelamento, preservando dados e uso locais.

## Uso pelo navegador

O navegador funciona somente online e não guarda dados financeiros. Por isso, depende do servidor e de contas, e não faz parte do MVP local. O momento e as condições de acesso ainda serão definidos ([#138](https://github.com/Proviziona/proviziona/issues/138)).

## Sem ordem definida

- aplicativo para iOS;
- orçamento compartilhado entre pessoas;
- servidor MCP para conectar assistentes de IA ao orçamento, na nuvem oficial e no self-host;
- importação de transações via Open Finance.

Itens podem mudar conforme o uso real mostrar prioridades melhores.
