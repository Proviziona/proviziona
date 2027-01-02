# Configuração do CLA Assistant

O [CLA Assistant](https://cla-assistant.io) pede a assinatura do [CLA](../../CLA.md) na primeira contribuição de cada pessoa. O serviço lê o texto de um Gist, não do repositório; por isso, os arquivos daqui são a fonte e o Gist é uma cópia.

## Ativação

Estes passos exigem a conta de quem administra a organização:

1. Em [gist.github.com](https://gist.github.com), criar um Gist **público** com dois arquivos:
   - `CLA.md`, com o conteúdo de [`CLA.md`](../../CLA.md);
   - `metadata`, sem extensão, com o conteúdo de [`metadata.json`](metadata.json).
2. Entrar em [cla-assistant.io](https://cla-assistant.io) com o GitHub e instalar o GitHub App do CLA Assistant na organização Proviziona, somente para o repositório `proviziona`.
3. Vincular o repositório `Proviziona/proviziona` ao Gist.
4. Na lista de usuários dispensados de assinar, informar:

   ```text
   Felipe-Cavalca,ScriptPlayerAgent,dependabot[bot]
   ```

5. Abrir um pull request com uma conta fora da lista e confirmar que o check `license/cla` fica pendente até a assinatura.

Só depois desse teste o check `license/cla` pode ser exigido na proteção da `main`. Exigi-lo antes bloquearia todos os pull requests.

## Alterações no acordo

1. Alterar `CLA.md`, com nova versão e data, por pull request.
2. Depois do merge, copiar o texto para o Gist.

O CLA Assistant pede nova assinatura nos pull requests seguintes quando o Gist muda.

## Dados das assinaturas

O serviço guarda a conta do GitHub, a data e os campos de `metadata.json`. Segundo o projeto, os dados ficam na Europa, no Microsoft Azure. A lista pode ser exportada em CSV pelo painel; convém guardar cópias periódicas fora do repositório, porque ela contém dados pessoais.
