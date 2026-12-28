FROM composer:2 AS composer

FROM php:8.6-cli-alpine AS runtime

# O PostgreSQL e o banco do servidor, por isso vem ligado.
ARG INSTALL_POSTGRESQL=1

WORKDIR /app

# A imagem oficial deixou de trazer a mbstring no PHP 8.6.
RUN apk add --no-cache oniguruma-dev \
    && docker-php-ext-install mbstring

RUN if [ "$INSTALL_POSTGRESQL" = "1" ]; then \
        apk add --no-cache libpq-dev \
        && docker-php-ext-install pdo_pgsql; \
    fi

# Uma falha ao iniciar responde 500 e vai para o log, sem expor detalhes na
# resposta nem os argumentos das funcoes no log. A versao do PHP nao e informada.
RUN printf '%s\n' 'display_errors=Off' 'log_errors=On' 'zend.exception_ignore_args=On' 'expose_php=Off' \
        > /usr/local/etc/php/conf.d/api.ini

FROM runtime AS dependencies

COPY --from=composer /usr/bin/composer /usr/bin/composer
COPY composer.json composer.lock ./

# Instala dependencias de producao a partir dos zips do Packagist (--prefer-dist).
# Pacotes de desenvolvimento ficam fora da imagem final.
RUN composer install --no-interaction --no-progress --prefer-dist --no-dev --optimize-autoloader

FROM runtime

COPY --from=dependencies /app/vendor ./vendor
COPY . .

# So storage/ aceita escrita da API, que nao roda como root.
RUN mkdir -p storage && chown www-data:www-data storage

USER www-data

EXPOSE 8080

# O ultimo argumento funciona como router script: qualquer path HTTP e
# encaminhado ao front controller quando nao corresponde a um arquivo publico.
CMD ["php", "-S", "0.0.0.0:8080", "-t", "public", "public/index.php"]
