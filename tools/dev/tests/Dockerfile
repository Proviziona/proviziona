# Imagem dos testes de tools/dev: Node para os testes; Git, jq e flock para os scripts.
FROM node:22-bookworm-slim
RUN apt-get update \
  && apt-get install --yes --no-install-recommends git jq \
  && rm -rf /var/lib/apt/lists/*
