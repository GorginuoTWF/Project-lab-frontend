# Project-lab-frontend

## Стек

Angular 21 (standalone-компоненты), TypeScript 5.9, Vitest. Продукт называется
«4VISO Risk Intelligence Portal» — конструктор логистических маршрутов (lanes) с оценкой
рисков и картой снабжения.

## Структура

- `core/` — сервисы и стейт: `session.store.ts` (фейковая сессия), `lane-workspace.store.ts`
  (данные маршрутов/отчётов), `risk-engine.service.ts` (собственный расчёт риска),
  `geo-lookup.service.ts`, `map-geometry.service.ts`, `toast.service.ts`.
- `shared/` — переиспользуемые компоненты: `supply-chain-map`, `transport-icon`.
- `shell/` — общий layout (топбар + сайдбар + `router-outlet`).
- `pages/` — шесть экранов: `auth`, `lane-builder`, `lane-editor`, `all-lanes`, `analysis`,
  `lane-overview`.

## Важно: логин фейковый, стейт — в `localStorage`

`SessionStore` (`core/session.store.ts`) — клиентская демо-сессия, не настоящая
аутентификация: `login()` просто пишет `{email, remember}` в `localStorage`, HTTP-запроса
нет. `LaneWorkspaceStore` — вся доменная модель (маршруты, стопы, отчёты, группы) — тоже
целиком в `localStorage`, к бэкенду не обращается. Это осознанное решение, принятое в первой
сессии работы над проектом.

## Важно: это НЕ `s6v41k/4VISO`

`s6v41k/4VISO` — совершенно другой, чужой репозиторий (Express + Mongoose + MongoDB на бэке,
Vue 3 + Vite + TS на фронте — не Angular). Он лежит **отдельно**, вне рабочего воркспейса, по
абсолютному пути:

```
C:\Users\knile\OneDrive\Web Fundamentals\_reference\4VISO-main
```

Этот путь — **read-only донор спецификации**, только для чтения его бэкенда как источника
доменной модели (см. `Project-lab-backend/docs/PORTING_SPEC.md`). Ничего оттуда не
копируется в этот репозиторий — ни компонентов, ни кода, ни зависимостей (`vite`/`vue` в этом
проекте не должно быть; `vitest` — легитимная тестовая зависимость самого Angular-проекта, не
имеет отношения к донору).

## Чем этот репозиторий владеет

- Angular UI, роутингом, всей клиентской доменной моделью (`core/models.ts`) и её
  персистентностью в `localStorage`.
- Собственным движком риск-скоринга (`risk-engine.service.ts`) — независимым от любого
  бэкенда, свой, более развитый набор факторов (режим транспорта, сложность маршрута,
  надёжность перевозчика, длина маршрута, наличие backup-варианта).

## Чем НЕ владеет

- Go-бэкендом — это отдельный репозиторий, `Project-lab-backend` (соседняя папка, свой
  `CLAUDE.md`). HTTP-запросов к нему сейчас не делает.
- Ничем из `s6v41k/4VISO`.
