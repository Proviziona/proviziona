<?php

declare(strict_types=1);

namespace App\Http\Controller;

use Elavora\Api\Framework\Application;
use Elavora\Api\Framework\Attributes\Action;
use Elavora\Api\Framework\Contracts\DatabaseConnectionFactory;
use LogicException;

/** Rotas que falham, so para os testes: /teste/erro e /teste/banco. */
final class TesteController
{
    #[Action]
    public function erro(): never
    {
        throw new LogicException('detalhe-interno');
    }

    #[Action]
    public function banco(): never
    {
        /** @var Application $app Criada por public/index.php. */
        global $app;
        /** @var DatabaseConnectionFactory $factory */
        $factory = $app->container()->get(DatabaseConnectionFactory::class);
        $factory->connection();

        throw new LogicException('O banco de teste deveria estar inacessivel.');
    }
}
