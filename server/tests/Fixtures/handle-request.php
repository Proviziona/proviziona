<?php

declare(strict_types=1);

// Atende uma requisicao GET por public/index.php, em um processo proprio. O log
// fica no stdout do processo e o resultado vai para um arquivo, para que os
// dois nao se misturem.
// Uso: php handle-request.php CAMINHO ARQUIVO_DO_RESULTADO [X_REQUEST_ID]

use Elavora\Api\Framework\Application;
use Elavora\Api\Framework\Contracts\DatabaseConnectionFactory;

require dirname(__DIR__) . '/bootstrap.php';
require __DIR__ . '/TesteController.php';

$_SERVER['REQUEST_METHOD'] = 'GET';
$_SERVER['REQUEST_URI'] = $argv[1];
if (isset($argv[3])) {
    $_SERVER['HTTP_X_REQUEST_ID'] = $argv[3];
}

ob_start();
require dirname(__DIR__, 2) . '/public/index.php';
$body = ob_get_clean();

/** @var Application $app */
file_put_contents($argv[2], json_encode([
    'status' => http_response_code(),
    'body' => $body,
    'database' => $app->container()->has(DatabaseConnectionFactory::class),
], JSON_THROW_ON_ERROR));
