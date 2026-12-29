<?php

declare(strict_types=1);

use Elavora\Api\Framework\Http\Request;

require dirname(__DIR__) . '/vendor/autoload.php';

// public/ deve ser a unica pasta exposta pelo servidor HTTP. O restante do
// projeto, incluindo configuracoes e dependencias, fica fora do document root.
$app = require dirname(__DIR__) . '/core/bootstrap/app.php';

// O framework usa este cabecalho sem validar, e um valor que nao e UTF-8 impede
// de gerar o log e a resposta. Sem ele, o framework cria um identificador.
if (preg_match('/^[A-Za-z0-9._-]{1,128}$/D', $_SERVER['HTTP_X_REQUEST_ID'] ?? '') !== 1) {
    unset($_SERVER['HTTP_X_REQUEST_ID']);
}

$response = $app->handle(Request::fromGlobals());

$app->emit($response);
