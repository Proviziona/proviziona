<?php

declare(strict_types=1);

// Atende uma requisicao em um processo proprio. O log fica no stdout do processo
// e o resultado vai para um arquivo, para que os dois nao se misturem.
// Uso: php handle-request.php CAMINHO ARQUIVO_DO_RESULTADO

use Elavora\Api\Framework\Application;
use Elavora\Api\Framework\Contracts\DatabaseConnectionFactory;
use Elavora\Api\Framework\Http\Request;

require dirname(__DIR__) . '/bootstrap.php';

/** @var Application $app */
$app = require dirname(__DIR__, 2) . '/core/bootstrap/app.php';

$app->get(path: '/teste/erro', handler: static function (): never {
    throw new LogicException('detalhe-interno');
});
$app->get(path: '/teste/banco', handler: static function () use ($app): never {
    /** @var DatabaseConnectionFactory $factory */
    $factory = $app->container()->get(DatabaseConnectionFactory::class);
    $factory->connection();

    throw new LogicException('O banco de teste deveria estar inacessivel.');
});

[, $path, $resultFile] = $argv;
$response = $app->handle(new Request(method: 'GET', path: $path));

file_put_contents($resultFile, json_encode([
    'status' => $response->status(),
    'body' => $response->body(),
    'database' => $app->container()->has(DatabaseConnectionFactory::class),
], JSON_THROW_ON_ERROR));
