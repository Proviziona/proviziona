<?php

declare(strict_types=1);

namespace App\Http;

use Elavora\Api\Framework\Exceptions\HttpException;
use Elavora\Api\Framework\Http\Request;
use Elavora\Api\Framework\Http\Response;
use Elavora\Api\Framework\Logging\Logger;
use Throwable;

/**
 * Registra no log as falhas que viram erro 500, porque o framework nao registra.
 *
 * A mensagem da excecao fica fora, pois pode conter dado pessoal. HttpException
 * e uma resposta prevista, nao uma falha.
 */
final class LogUnhandledExceptions
{
    public function __construct(private readonly Logger $logger) {}

    /** @param callable(Request): Response $next */
    public function __invoke(Request $request, callable $next): Response
    {
        try {
            return $next($request);
        } catch (HttpException $exception) {
            throw $exception;
        } catch (Throwable $exception) {
            $this->logger->exception($exception, [
                'file' => $exception->getFile(),
                'line' => $exception->getLine(),
            ]);

            throw $exception;
        }
    }
}
