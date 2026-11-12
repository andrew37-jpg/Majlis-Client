> Исторический отчёт миграции. Деморежим позднее удалён; актуальные команды и проверки — [README](../../README.md); результаты тех проверок — в [VERIFICATION.md](VERIFICATION.md).

# Миграция MAJLIS на Nuxt — 20.10.2026

Проект: /Users/andreyromanov/Desktop/Majlis_пользователь

## Реализация
- Nuxt 4.6.2, ssr: false, pages: true в nuxt.config.js.
- Маршруты app/pages; общая оболочка app/layouts/default.vue. Пользовательского app.vue нет.
- Удалены прежний src, ручной Vue Router, отдельная Vite-конфигурация и Python launcher.
- API подключён через клиентский Nuxt plugin и runtimeConfig.public; Telegram/MAX, mock и API режимы сохранены.
- Локальный Node 22.22.3. WebStorm открыт на этой же папке; конфигурация MAJLIS Nuxt запускает npm run dev на http://localhost:3000.
- Резервная копия до миграции: work/before-nuxt в рабочей папке Codex.

## Проверки
- npm test: 18 тестов прошли.
- npm run build:demo: успешно.
- npm run build:api с тестовым origin https://api.example.invalid: успешно; это проверка сборки, без подключения API.
- npm run generate:demo: успешно, статический результат .output/public.
- Браузер: главная, список заказов, карточка заказа и перезагрузка вложенного адреса отображаются; ошибок и предупреждений консоли при этих проверках нет.

## Границы проверки
Реальные запросы к бэкенду и запуск внутри Telegram/MAX не подтверждены. Локальный запуск использует демонстрационные данные.

## Запуск
В WebStorm выберите MAJLIS Nuxt и Run. Либо выполните npm run dev в терминале проекта.
Для API настройте .env.api.local по .env.api.example и используйте MAJLIS API / npm run dev:api.
Для статического размещения используйте npm run generate, затем .output/public и fallback на index.html.
