# Satisfying Studio

Локальная веб-студия процедурных анимаций. В первом рабочем срезе доступен **Ring Escape** («Побег из колец»): живой предпросмотр, пауза, шаг, рестарт, seed, изменение физики и оформления, вариации с блокировками. Из меню «Экспорт» можно скачать PNG текущего кадра или покадровый **MP4 720×1280, 30 FPS, 1–15 с, без звука**. В MP4 доступен выбор H.264 (по умолчанию) или H.265, если браузер умеет кодировать выбранный профиль через WebCodecs. MP4 строится с начала сцены, не меняя предпросмотр. Другие пресеты, библиотека проектов и звук описаны в [ТЗ](PLAN.md), но пока не реализованы.

Интерфейс — Material Design 3 Expressive. Go раздаёт приложение и не кодирует видео: обработка и скачивание происходят в браузере.

## Публикация на GitHub Pages

1. В настройках репозитория откройте **Settings → Pages → Build and deployment** и выберите **Source: GitHub Actions**.
2. После попадания workflow в `main` публикация запускается автоматически при каждом push в `main`. Если Pages включили позже, запустите **Actions → GitHub Pages → Run workflow** на ветке `main`.
3. Откройте ссылку из успешного деплоя. Для этого репозитория стандартный адрес — **https://blestafist.github.io/Satisfying-Studio/**.

Фронтенд собирается на GitHub и раздаётся по HTTPS без Go, Docker и `/healthz`. Данные проектов остаются в браузере; экспорт MP4 по-прежнему зависит от поддержки кодека в браузере.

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
(cd web && npm ci && npm run typecheck && npm test && npm run build)
(cd server && go test ./... && go vet ./...)
(cd server && go run ./cmd/studio)
```

Go по умолчанию слушает `127.0.0.1:8080` и читает `../web/dist` относительно `server/`. Переопределения: `STUDIO_ADDR`, `STUDIO_WEB_DIR`. В образе — только статический Go-бинарник и сборка фронтенда; контейнеру не нужны тома, Node.js или база данных.

Браузерные проверки требуют Chromium (`npx playwright install chromium`) и `ffprobe`. Из `web/` выполните `npm run test:e2e` для редактора и скачивания файлов или `npm run smoke:mp4` для отдельной проверки кодировщика. Подробности и границы проверенной поддержки — в [docs/EXPORT.md](docs/EXPORT.md).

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
