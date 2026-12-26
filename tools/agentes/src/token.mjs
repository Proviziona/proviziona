import { gerarToken } from './github.mjs';

// Uma informação por linha, para agente.sh: token, login e id do usuário do app.
try {
  const { token, login, id } = await gerarToken(process.argv[2], '/chaves');
  console.log(`${token}\n${login}\n${id}`);
} catch (erro) {
  console.error(erro.message);
  process.exit(1);
}
