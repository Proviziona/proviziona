<?php

declare(strict_types=1);

use App\Http\HttpRoutes;
use App\Http\LogUnhandledExceptions;
use Elavora\Api\Framework\Application;
use Elavora\Api\Framework\Bootstrap\ApplicationBootstrap;
use Elavora\Api\Framework\Logging\Logger;

return ApplicationBootstrap::create(
    basePath: dirname(__DIR__, 2),
    // Registre aqui as extensoes proprias do projeto e as que substituem configuracoes.
    // As extensoes instaladas e selecionadas no .env sao registradas pelo framework.
    extensions: [],
    configure: static function (Application $app): void {
        /** @var Logger $logger */
        $logger = $app->container()->get(Logger::class);
        $app->middleware(new LogUnhandledExceptions($logger));

        HttpRoutes::register($app);
    },
    // Sem um destino de log, um erro 500 nao deixaria rastro.
    environment: [...getenv(), 'LOG_DRIVER' => getenv('LOG_DRIVER') ?: 'stdout'],
);
