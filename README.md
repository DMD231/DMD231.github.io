# Сборка — конструктор FPV-дронов

**Демо:** https://dmd231.github.io

Независимый каталог для самостоятельной сборки дронов: подбор совместимых комплектующих,
цены магазинов РФ, мега-гайды со схемами пайки, прошивки и готовые дроны.

## Что внутри

- **Конструктор** (`/constructor`) — квиз по цели (фристайл / дальнолет / съемка), live-проверка
  совместимости (монтаж, вольтаж, аналог/цифра, ELRS-диапазоны), смета и время полета
- **Каталог** (`/catalog`) — 32 детали с официальными фото, полными характеристиками,
  реальными отзывами и кнопками РФ-магазинов; у каждого товара своя карточка (`/catalog/[id]`)
- **Готовые дроны** (`/ready`) — 9 BNF/RTF: Mobula6, GEPRC (MARK5, MOZ7, Cinebot…), DJI (Avata 2, Mini 4 Pro, Mavic 3 Pro)
- **Гайды** (`/guides`) — 6 подробных: сборка 5", пайка, ELRS, Betaflight, INAV-дальнолет, ремонт + SVG-схемы подключения
- **Прошивки** (`/firmware`) — Betaflight, INAV, ArduPilot, ELRS, Bluejay, OpenVTX
- **Магазины РФ** (`/stores`) — 13 точек: что где брать

## Стек

Next.js 16 (App Router, статический экспорт), React 19, Tailwind CSS 4, TypeScript.
Шрифты: Unbounded + Manrope + JetBrains Mono (все с кириллицей).

## Запуск

```bash
npm install
npm run dev      # http://localhost:3000
npm run build    # статика в папке out/
```

## Деплой

GitHub Pages, автоматически через `.github/workflows/deploy.yml` при пуше в `main`.
Репозиторий должен называться `<username>.github.io` — тогда сайт лежит в корне.

## Данные

- `src/data/parts.ts` — детали (цены — ориентиры РФ, сверяй наличие)
- `src/data/ready.ts` — готовые дроны
- `src/data/stores.ts` — магазины
- `src/data/content.ts` — гайды и прошивки
- Фото товаров — официальные сайты производителей и магазинов, лежат в `public/images/`

## Живые цены

Файлы src/data/live-prices.json и src/data/live-images.json обновляет парсер:

    npm run parse
    npm run parse:images
    npm run parse:refresh

Парсер соблюдает robots.txt: магазины с запретом на поиск (FNSmart, Dronextech, CopterTime) не опрашиваются. GitHub Actions запускает обновление ежедневно перед сборкой.

БПЛА тяжелее 150 г — учет в Росавиации. Частоты и мощность VTX — по законодательству РФ.
