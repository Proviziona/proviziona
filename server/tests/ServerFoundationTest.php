<?php

declare(strict_types=1);

use PHPUnit\Framework\Attributes\TestWith;
use PHPUnit\Framework\TestCase;

/**
 * Cada requisicao roda em um processo proprio, so com as variaveis informadas:
 * o ambiente e o .env de quem executa os testes nao interferem.
 */
final class ServerFoundationTest extends TestCase
{
    // O dominio .invalid nunca existe (RFC 2606).
    private const array UNREACHABLE_DATABASE = [
        'DB_DRIVER' => 'postgresql',
        'DB_HOST' => 'banco.invalid',
        'DB_PORT' => '5432',
        'DB_DATABASE' => 'base-de-teste',
        'DB_USERNAME' => 'usuario-de-teste',
        'DB_PASSWORD' => 'senha-de-teste',
    ];

    // Todos os tipos de caractere permitidos, com o tamanho maximo: 128.
    private const string LONGEST_REQUEST_ID = 'Pedido_1.a-b-------------------------------------------------'
        . '-------------------------------------------------------------------';

    public function testHealthDoesNotDependOnTheConfiguredDatabase(): void
    {
        $result = $this->handle('/health', self::UNREACHABLE_DATABASE);

        self::assertSame(200, $result['status']);
        self::assertSame('{"status":"ok"}', $result['body']);
    }

    public function testPostgresqlIsRegisteredOnlyWhenConfigured(): void
    {
        self::assertFalse($this->handle('/health')['database']);
        self::assertTrue($this->handle('/health', self::UNREACHABLE_DATABASE)['database']);
    }

    public function testInternalErrorHidesDetailsFromTheResponse(): void
    {
        $result = $this->handle('/teste/erro');

        self::assertSame(500, $result['status']);
        self::assertSame('Internal Server Error', $this->decode($result['body'])['message']);
        foreach (['detalhe-interno', 'LogicException', '.php'] as $detail) {
            self::assertStringNotContainsString($detail, $result['body']);
        }
    }

    public function testInternalErrorIsLoggedToStdoutWithoutEnvironment(): void
    {
        $result = $this->handle('/teste/erro');

        $this->assertErrorLogged($result, 'LogicException');
    }

    public function testDatabaseFailureIsLoggedWithoutLeakingTheConnection(): void
    {
        $result = $this->handle('/teste/banco', self::UNREACHABLE_DATABASE);

        self::assertSame(500, $result['status']);
        foreach (['banco.invalid', 'base-de-teste', 'usuario-de-teste', 'PDO'] as $detail) {
            self::assertStringNotContainsString($detail, $result['body']);
        }
        $this->assertErrorLogged($result, 'PDOException');
        self::assertStringNotContainsString('senha-de-teste', $result['body'] . $result['stdout']);
    }

    #[TestWith(["\xff"], 'UTF-8 invalido')]
    #[TestWith(['com espaco'], 'caractere nao permitido')]
    #[TestWith([self::LONGEST_REQUEST_ID . 'a'], 'mais de 128 caracteres')]
    public function testInvalidRequestIdIsReplaced(string $requestId): void
    {
        $result = $this->handle('/nao-existe', requestId: $requestId);

        self::assertSame(404, $result['status']);
        $this->assertGeneratedRequestId($requestId, $result['body']);
    }

    public function testInvalidRequestIdDoesNotHideTheErrorFromTheLog(): void
    {
        $result = $this->handle('/teste/erro', requestId: "\xff");

        self::assertSame(500, $result['status']);
        $this->assertGeneratedRequestId("\xff", $result['body']);
        $this->assertErrorLogged($result, 'LogicException');
    }

    public function testValidRequestIdIsKept(): void
    {
        $result = $this->handle('/teste/erro', requestId: self::LONGEST_REQUEST_ID);

        self::assertSame(self::LONGEST_REQUEST_ID, $this->decode($result['body'])['request_id']);
        $this->assertErrorLogged($result, 'LogicException');
    }

    private function assertGeneratedRequestId(string $received, string $body): void
    {
        $requestId = $this->decode($body)['request_id'];

        self::assertNotSame($received, $requestId);
        self::assertMatchesRegularExpression('/^[A-Za-z0-9._-]{1,128}$/D', $requestId);
    }

    /**
     * O log tem uma entrada JSON por linha. A do erro traz a classe da excecao
     * e o request_id da resposta, para que a pessoa encontre o motivo.
     *
     * @param array{body: string, stdout: string} $result
     */
    private function assertErrorLogged(array $result, string $exception): void
    {
        $lines = array_filter(explode("\n", $result['stdout']));
        self::assertNotSame([], $lines, 'O erro 500 deve aparecer no log em stdout.');

        $errors = array_filter($lines, function (string $line) use ($result, $exception): bool {
            $entry = $this->decode($line);

            return ($entry['level'] ?? null) === 'error'
                && ($entry['request_id'] ?? null) === $this->decode($result['body'])['request_id']
                && str_contains($line, $exception);
        });
        self::assertNotSame([], $errors, "Nenhuma entrada de erro com $exception:\n" . $result['stdout']);
    }

    /** @return array<string, mixed> */
    private function decode(string $json): array
    {
        return json_decode($json, associative: true, flags: JSON_THROW_ON_ERROR);
    }

    /**
     * @param array<string, string> $environment
     *
     * @return array{status: int, body: string, database: bool, stdout: string}
     */
    private function handle(string $path, array $environment = [], ?string $requestId = null): array
    {
        $resultFile = (string) tempnam(sys_get_temp_dir(), 'servidor-');

        try {
            $process = proc_open(
                [
                    PHP_BINARY,
                    __DIR__ . '/Fixtures/handle-request.php',
                    $path,
                    $resultFile,
                    ...($requestId === null ? [] : [$requestId]),
                ],
                [1 => ['pipe', 'w'], 2 => ['redirect', 1]],
                $pipes,
                env_vars: $environment,
            );
            self::assertIsResource($process);
            $stdout = (string) stream_get_contents($pipes[1]);
            self::assertSame(0, proc_close($process), $stdout);

            return [...$this->decode((string) file_get_contents($resultFile)), 'stdout' => $stdout];
        } finally {
            unlink($resultFile);
        }
    }
}
