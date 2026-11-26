# Satisfying Studio

Локальная веб-студия процедурных анимаций. Сейчас готов каркас запуска и стартовая страница; редактор, восемь живых пресетов и браузерный экспорт MP4 описаны в [ТЗ](PLAN.md), но ещё не реализованы. Интерфейс — Material Design 3 Expressive. Проекты и экспорт останутся в браузере: Go раздаёт приложение, не принимает файлы пользователя и не кодирует видео.

## Запуск в Docker

Нужны Docker Engine / Docker Desktop и Compose v2. Go и Node.js на хосте не нужны.

```sh
docker compose up --build -d
curl -fsS http://localhost:8080/healthz
```

Открыть **http://localhost:8080**. Для другого порта: `STUDIO_PORT=8090 docker compose up --build -d`. Остановить: `docker compose down`. По умолчанию порт доступен только с этого компьютера. Для публичного размещения используйте HTTPS на обратном прокси: браузерным API кодирования нужен secure context (`localhost` подходит для разработки).

## Локальная разработка

Node.js 26 LTS (от 26.13.1), npm и Go 1.26 или новее.

```sh
cd web
npm ci
npm run dev             # Vite с горячим обновлением
```

Проверить production-режим без Docker, из корня репозитория:

```sh
(cd web && npm ci && npm run typecheck && npm run build)
(cd server && go test ./... && go vet ./...)
(cd server && go run ./cmd/studio)
```

Go по умолчанию слушает `127.0.0.1:8080` и читает `../web/dist` относительно `server/`. Переопределения: `STUDIO_ADDR`, `STUDIO_WEB_DIR`. В образе — только статический Go-бинарник и сборка фронтенда; контейнеру не нужны тома, Node.js или база данных.

## Структура

```text
server/                 Go-модуль; HTTP-точка входа в cmd/studio/
web/                    React, TypeScript, Vite и npm lockfile
  src/app/              Корневой экран и компоновка приложения
  src/ui/               Общие токены и компоненты M3 Expressive
docs/                   ТЗ редактора, пресетов, видео и звука
Dockerfile              Сборка в несколько этапов
compose.yaml            Запуск одним сервисом
```

Будущие границы симуляции, пресетов, рендера, медиа и проектов — в [AGENTS.md](AGENTS.md). Там же правила маленьких проверяемых коммитов и безопасного отката через `git revert`. GitHub Actions на push и pull request собирает контейнер, проверяет `/healthz`, страницу и JS из production-сборки.
