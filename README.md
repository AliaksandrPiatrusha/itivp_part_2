# itivp_part_2 — REST API интернет-магазина одежды

Лабораторная работа №21–23. Серверное приложение на Node.js + Express.js для управления
каталогом товаров, корзиной и заказами интернет-магазина одежды.

В лаб. №23 добавлены регистрация и вход пользователей (bcrypt + JWT), middleware проверки
токена и ролевая модель доступа (RBAC: `user`, `admin`). Корзина стала персональной,
заказы привязаны к пользователю.

Данные хранятся в PostgreSQL через ORM Sequelize (лаб. №22). Слой `src/models/*.model.js`
сохранил прежние сигнатуры функций из лаб. №1, но внутри вызывает Sequelize-модели из
`src/db/models/` вместо временных массивов в памяти.

В лаб. №24 добавлен клиент на React + Vite в папке [`client/`](client/README.md): корзина
с хранением в `localStorage`, фильтрацией, сортировкой и автосохранением (`useState`, `useEffect`).

В лаб. №25 клиент переведён с `localStorage` на этот REST API: вход по JWT, загрузка корзины
с сервера, CRUD с оптимистичным обновлением и откатом при ошибке, поиск по каталогу на сервере
с debounce, постраничная загрузка каталога с кнопкой «Показать ещё». На сервере добавлены CORS
(пакет `cors`), параметры `search`, `limit`, `offset` у `GET /api/products`, смена размера
в `PUT /api/cart/items/:itemId` и сид с дополнительными товарами. Подробнее — [`client/README.md`](client/README.md).

В лаб. №26 добавлена параллельная реализация каталога, корзины и заказов на MongoDB (ODM Mongoose)
под префиксом `/api/mongo`. Реляционный API на PostgreSQL продолжает работать без изменений.
Подробнее — раздел [MongoDB (лаб. №26)](#mongodb-лаб-26).

В лаб. №28 приложение упаковано в Docker-контейнеры: backend, frontend (nginx), PostgreSQL и MongoDB
запускаются одной командой `docker compose up --build`. Подробнее — раздел [Docker (лаб. №28)](#docker-лаб-28).

В курсовой работе клиент оформлен как витрина магазина MyBasket: карточки товаров с фотографиями
(файлы в `client/public/products`, источники и лицензия — в `CREDITS.md` там же). Почти у каждого цвета
товара есть своё фото, снятое именно в этом цвете: при выборе цвета меняются фото в карточке, на странице товара, в корзине и
в заказе. Администратор загружает основное фото и фото по цветам прямо из формы товара; товар без
фото показывается SVG-рисунком в выбранном цвете. Рейтинг и отзывы, избранное, выбор цвета и размера,
фильтры по категории, цвету, размеру и цене, сортировка по популярности, рейтингу, новизне и цене,
страница товара `/products/:id`, админ-таблица товаров с постраничным выводом.

## Быстрый старт (Docker)

```bash
git clone https://github.com/AliaksandrPiatrusha/itivp_part_2.git
cd itivp_part_2
git checkout coursework
copy .env.example .env      # Linux/macOS: cp .env.example .env; задайте POSTGRES_PASSWORD и JWT_SECRET
docker compose up --build
```

После запуска откройте `http://localhost`. API доступен на `http://localhost:5000/api`, проверка
состояния — `http://localhost:5000/health`. Запуск без Docker описан в разделе [Установка и запуск](#установка-и-запуск).

### Тестовые учётные записи

Создаются сидами при первом запуске:

| Роль | Email | Пароль | Возможности |
|---|---|---|---|
| Администратор | `admin@shop.local` | `Admin123!` | управление товарами, все заказы, смена статусов, чат поддержки |
| Покупатель | `user@shop.local` | `User123!` | каталог, корзина, оформление и просмотр своих заказов, чат поддержки |

Адреса и пароли можно переопределить переменными `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `DEMO_USER_EMAIL`,
`DEMO_USER_PASSWORD`. Новый покупатель регистрируется на странице `/register`.

### Браузеры

Приложение проверено в Microsoft Edge 158 (Chromium). Сборка Vite рассчитана на браузеры
не старше Chrome 111, Edge 111, Firefox 114 и Safari 16.4.

## Стек

- Node.js
- Express 4, cors
- PostgreSQL + Sequelize 6 (ORM), sequelize-cli (миграции и сиды)
- MongoDB (Atlas или локально) + Mongoose (ODM) — лаб. №26
- Socket.IO (сервер) и socket.io-client (React) — лаб. №27
- jsonwebtoken (JWT), bcrypt (хеширование паролей)
- nodemon (dev)
- Клиент: React 19 + Vite, axios
- Docker, Docker Compose, nginx (reverse-proxy) — лаб. №28

## Установка и запуск

```bash
git clone https://github.com/AliaksandrPiatrusha/itivp_part_2.git
cd itivp_part_2
git checkout coursework
npm install
```

Создайте файл `.env` на основе `.env.example`, укажите строку подключения к своей БД и секрет JWT:

```
DATABASE_URL=postgres://postgres:postgres@127.0.0.1:5432/clothing_store_lab2
PORT=3000
JWT_SECRET=<длинная случайная строка>
JWT_EXPIRES_IN=1h
# CORS_ORIGIN=http://localhost:5173
```

`CORS_ORIGIN` — необязательный список адресов React-клиента, которым разрешены запросы
из браузера. Если он не задан, разрешены `http://localhost` и `http://127.0.0.1` на любом порту:
Vite может запуститься на 5174 и далее, если порт 5173 занят. Без `JWT_SECRET` сервер не запустится. Сгенерировать секрет можно командой
`node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`.

Примените миграции и наполните базу тестовыми данными:

```bash
npm run db:migrate
npm run db:seed
```

Сид создаёт администратора `admin@shop.local` / `Admin123!` (переопределяется переменными
`ADMIN_EMAIL` и `ADMIN_PASSWORD`). Если товары уже засеяны, достаточно запустить только этот сид:
`npx sequelize-cli db:seed --seed 20260930100200-admin-user.js`.
Дополнительные 14 товаров для постраничного каталога (лаб. №25):
`npx sequelize-cli db:seed --seed 20261028120000-more-products.js`.
Демо-история заказов за последний год для раздела «Статистика» (телефон `+375290000000`, удаляется
откатом сида): `npx sequelize-cli db:seed --seed 20261212100000-demo-order-history.js`.

Запустите сервер:

```bash
npm run dev
```

Сервер стартует на `http://localhost:3000`. Порт можно переопределить переменной окружения `PORT`.

Запустите клиент (во втором терминале) и откройте `http://localhost:5173`:

```bash
cd client
npm install
copy .env.example .env   # Linux/macOS: cp .env.example .env
npm run dev
```

Скрипты:

| Команда | Назначение |
|---|---|
| `npm start` | Запуск в обычном режиме |
| `npm run dev` | Запуск через nodemon с автоперезагрузкой |
| `npm run db:migrate` | Применить миграции Sequelize |
| `npm run db:migrate:undo` | Откатить последнюю миграцию |
| `npm run db:seed` | Заполнить БД тестовыми данными |
| `npm run db:seed:undo` | Удалить тестовые данные |
| `npm run mongo:seed` | Заполнить MongoDB тестовыми товарами (лаб. №26) |
| `npm run db:deploy` | Миграции и сиды одной командой (используется при деплое на Render) |
| `npm run test:db` | Поднять тестовые PostgreSQL и MongoDB в Docker |
| `npm test` | Запустить тесты Jest |
| `npm run test:coverage` | Тесты с отчётом о покрытии кода |
| `npm run test:db:stop` | Остановить тестовые базы |

## Структура проекта

```
├── server.js                 точка входа, запуск HTTP-сервера
├── requests.http             набор запросов для REST Client
├── config/config.js          конфигурация подключения Sequelize (читает DATABASE_URL)
├── migrations/                миграции схемы БД
├── seeders/                   сиды с тестовыми данными
├── .sequelizerc               пути sequelize-cli к config/моделям/миграциям/сидам
└── src/
    ├── app.js                конфигурация Express, подключение middleware
    ├── routes/               объявление URL и HTTP-методов
    ├── controllers/          валидация входных данных, формирование ответа
    ├── models/               слой доступа к данным (обёртка над Sequelize-моделями)
    ├── db/models/            Sequelize-модели (User, Product, CartItem, Order, OrderItem) и bootstrap
    ├── middleware/           auth (проверка JWT), isAdmin (RBAC), обработка 404 и ошибок
    └── utils/                ApiError, валидаторы, asyncHandler для async-роутов
```

Разделение слоёв позволило заменить хранилище на базу данных, изменив только слой `models/`
(контроллеры и роуты почти не изменились — добавились только `async`/`await`).

## База данных

Схема состоит из семи таблиц:

- **Users** — пользователи (`email` (unique), `passwordHash` (bcrypt, 10 раундов), `role`: `user` | `admin`).
- **Products** — каталог товаров (`title`, `category`, `sizes` (JSON), `colors` (JSON, до 10 цветов),
  `description`, `imageUrl` (путь от корня сайта или ссылка http(s), до 500 символов), `colorImages`
  (JSON «цвет → фото», ключи только из `colors`), `price`, `variantStock` (JSON
  «цвет → размер → свободный остаток», у товара без цветов — ключ `""`), `stock` (сумма по всем
  вариантам), `discountPercent`). Если `variantStock` не передан, `stock` делится между всеми
  сочетаниями цвета и размера поровну.
- **CartItems** — позиции корзины пользователя (`userId`, `size`, `color`, `quantity`), уникальность
  `(userId, productId, size, color)`.
- **Orders** — заказы (`userId`, данные покупателя, `status`, `total`), `belongsTo User`.
- **OrderItems** — позиции заказа (снимок товара на момент оформления: название, размер, цвет, цена).
- **Reviews** — отзывы (`userId`, `productId`, `rating` 1–5 с CHECK-ограничением, `comment`);
  один отзыв пользователя на товар (уникальный индекс).
- **Favorites** — избранное (`userId`, `productId`), уникальная пара.
- **Colors** — известные цвета и их оттенки (`name` до 30 символов, уникальное, в нижнем регистре; `hex` — `#rrggbb`).
  Цвета товара, которых нет в справочнике, добавляются в него автоматически при создании и правке товара.

Связи один-ко-многим: `Product.hasMany(CartItem | OrderItem | Review | Favorite)`,
`User.hasMany(Review | Favorite)`, `Order.hasMany(OrderItem, { as: 'items' })`. Удаление заказа
каскадно удаляет позиции, удаление товара — его отзывы и записи избранного.

## Аутентификация и авторизация

1. `POST /api/auth/register` принимает `email` и `password`, проверяет уникальность email,
   хеширует пароль `bcrypt.hash(password, 10)` и сохраняет пользователя с ролью `user`
   (поле `role` из тела запроса игнорируется).
2. `POST /api/auth/login` сверяет пароль через `bcrypt.compare` и возвращает JWT,
   подписанный `JWT_SECRET` (HS256), с полезной нагрузкой `{ id, email, role }` и сроком жизни `JWT_EXPIRES_IN` (по умолчанию `1h`).
3. Защищённые запросы передают токен в заголовке `Authorization: Bearer <token>`.
   Middleware `src/middleware/auth.js` проверяет подпись и срок действия и кладёт
   расшифрованную нагрузку в `req.user`. Без токена или с недействительным токеном возвращается 401.
4. Middleware `src/middleware/isAdmin.js` (ролевая модель, дополнительный механизм лаб. №23)
   пропускает только пользователей с `role: "admin"`, остальным возвращает 403.

Доступ к ресурсам:

| Ресурс | Гость | `user` | `admin` |
|---|---|---|---|
| Каталог (чтение) | ✔ | ✔ | ✔ |
| Каталог (создание, изменение, удаление) | — | — | ✔ |
| Корзина, избранное | — | свои | свои |
| Отзывы (чтение) | ✔ | ✔ | ✔ |
| Отзывы (создание, изменение) | — | свой | свой |
| Удаление отзыва | — | свой | любой |
| Оформление заказа | — | ✔ | ✔ |
| Просмотр заказов | — | только свои | все |
| Изменение и удаление заказов | — | — | ✔ |
| Управление пользователями | — | — | ✔ |

## Эндпоинты

Базовый префикс — `/api`. Колонка «Доступ»: `—` — без токена, `auth` — нужен JWT, `admin` — JWT администратора.

### Аутентификация и пользователи

| Метод | Маршрут | Назначение | Доступ | Успех | Ошибки |
|---|---|---|---|---|---|
| POST | `/api/auth/register` | Регистрация | — | 201 | 400, 409 |
| POST | `/api/auth/login` | Вход, выдача JWT | — | 200 | 400, 401 |
| GET | `/api/profile` | Данные текущего пользователя | auth | 200 | 401 |
| GET | `/api/users` | Список пользователей | admin | 200 | 401, 403 |
| PATCH | `/api/users/:id/role` | Назначить роль `user`/`admin` | admin | 200 | 400, 401, 403, 404 |
| DELETE | `/api/users/:id` | Удалить пользователя | admin | 204 | 400, 401, 403, 404 |

### Товары

| Метод | Маршрут | Назначение | Доступ | Успех | Ошибки |
|---|---|---|---|---|---|
| GET | `/api/products` | Каталог, фильтры `?category=&size=&color=&minPrice=&maxPrice=&search=` (`search` — подстрока названия, описания или цвета без учёта регистра), сортировка `?sort=`, пагинация `?limit=&offset=` | — | 200 | 400 |
| GET | `/api/products/:id` | Товар по ID | — | 200 | 400, 404 |
| POST | `/api/products` | Добавить товар | admin | 201 | 400, 401, 403 |
| PUT | `/api/products/:id` | Полная замена товара; позиции корзин с убранными цветом или размером удаляются, их владельцы получают `cart:changed` | admin | 200 | 400, 401, 403, 404 |
| DELETE | `/api/products/:id` | Удалить товар | admin | 204 | 400, 401, 403, 404 |

Ответ `GET /api/products` содержит `meta`: `{ total, limit, offset, hasMore }`, где `total` — число
товаров, подходящих под фильтры. `limit` — от 1 до 100. Без `limit` возвращается весь список
(`limit: null`). Пример: `GET /api/products?limit=6&offset=6` — вторая страница по 6 товаров.

Каждый товар содержит `colors`, `description`, `imageUrl`, `colorImages`, средний `rating` (или `null`)
и `reviewsCount`. `colorImages` — объект `{ "чёрный": "/products/hoodie-basic--black.jpg" }`: цвет,
которого нет в `colors`, или некорректная ссылка дают 400; для цвета без своего фото показывается
`imageUrl`. В корзине у позиции есть `imageUrl` и `colorImages` товара, в заказе `imageUrl` — уже фото
выбранного цвета.
Сортировка `sort`: `popular` (по числу отзывов), `rating` (по средней оценке, товары без оценок
в конце), `new`, `price_asc`, `price_desc`. Неизвестная сортировка, нечисловая или отрицательная
цена и `minPrice > maxPrice` дают 400.

### Отзывы

| Метод | Маршрут | Назначение | Доступ | Успех | Ошибки |
|---|---|---|---|---|---|
| GET | `/api/products/:id/reviews` | Отзывы товара (новые сверху) и `meta: { total, average, distribution }` | — | 200 | 400, 404 |
| POST | `/api/products/:id/reviews` | Оставить отзыв `{ rating, comment? }` | auth | 201 | 400, 401, 404, 409 |
| PUT | `/api/products/:id/reviews/:reviewId` | Изменить свой отзыв | auth | 200 | 400, 401, 403, 404 |
| DELETE | `/api/products/:id/reviews/:reviewId` | Удалить свой отзыв (admin — любой) | auth | 204 | 400, 401, 403, 404 |

### Избранное

| Метод | Маршрут | Назначение | Доступ | Успех | Ошибки |
|---|---|---|---|---|---|
| GET | `/api/favorites` | Товары из избранного (новые сверху) | auth | 200 | 401 |
| POST | `/api/favorites` | Добавить `{ productId }` (если уже есть — 200) | auth | 201 | 400, 401, 404 |
| DELETE | `/api/favorites/:productId` | Убрать из избранного | auth | 204 | 400, 401, 404 |

### Цвета

| Метод | Маршрут | Назначение | Доступ | Успех | Ошибки |
|---|---|---|---|---|---|
| GET | `/api/colors` | Известные цвета с оттенками, у каждого `productsCount` — в скольких товарах используется | все | 200 | — |
| GET | `/api/colors/:id` | Цвет по ID | все | 200 | 400, 404 |
| POST | `/api/colors` | Запомнить оттенок нового цвета `{ name, hex }` | admin | 201 | 400, 401, 403, 409 |

Цвета принадлежат товарам: отдельной страницы для них нет. В админке у товара есть блок «Цвета товара» —
список цветов с кнопкой «×» и строка «Добавить цвет» (подсказки из известных цветов, оттенок подставляется
сам; для нового цвета оттенок задаётся палитрой и запоминается через `POST /api/colors`). Первый цвет —
основной, к нему относится основное фото. Новые цвета рассылаются всем по веб-сокету (`colors:changed`),
фильтр каталога обновляется без перезагрузки.

### Статистика

| Метод | Маршрут | Назначение | Доступ | Успех | Ошибки |
|---|---|---|---|---|---|
| GET | `/api/stats?days=30` | Сводка за период (`days`: 7, 30, 90 или 365; по умолчанию 30) | admin | 200 | 400, 401, 403 |

Ответ содержит:
- `totals` и `previous` — выручка, заказы, проданные товары, средний чек, покупатели, отменённые
  заказы за период и за такой же период до него;
- `sales` — выручка, заказы и товары по дням (7 и 30 дней), неделям (90 дней) или месяцам (год);
- `byStatus`, `topProducts` (лидеры продаж с выручкой прошлого периода), `categories`;
- `reviews` — число и средняя оценка за период и до него, распределение оценок, средняя нарастающим итогом
  по датам, отзывы по товарам с тенденцией (средняя за период минус средняя до него);
- `carts` — что сейчас лежит в корзинах, `lowStock` — товары с остатком до 5 шт. или закончившимися вариантами.

Отменённые заказы в выручку не входят, дни считаются по времени Минска. В админке это раздел «Статистика»:
плашки с динамикой, график с подсказками и таблицей данных, лидеры продаж, категории, статусы, отзывы.
Страница обновляется сама при новых и изменённых заказах (события `order:*`).

### Загрузка фото

| Метод | Маршрут | Назначение | Доступ | Успех | Ошибки |
|---|---|---|---|---|---|
| POST | `/api/uploads` | Загрузить фото: тело — сам файл, `Content-Type: image/jpeg`, `image/png` или `image/webp`, до 5 МБ. Ответ `{ url, size }` | admin | 201 | 401, 403, 413, 415 |
| GET | `/api/uploads/:name` | Отдать загруженный файл | — | 200 | 404 |

Тип файла проверяется по его первым байтам, а не только по заголовку, имя файла сервер генерирует сам
(UUID). Полученный `url` записывается в `imageUrl` или `colorImages` товара. Файлы хранятся в каталоге
`uploads/` (или `UPLOAD_DIR`), в Docker — в томе `uploads`.

### Корзина

Все маршруты требуют токен; каждый пользователь работает только со своей корзиной.

| Метод | Маршрут | Назначение | Доступ | Успех | Ошибки |
|---|---|---|---|---|---|
| GET | `/api/cart` | Содержимое корзины и сумма | auth | 200 | 401 |
| POST | `/api/cart/items` | Добавить позицию `{ productId, size, quantity, color }` (`color` обязателен, если у товара есть цвета) | auth | 201 | 400, 401, 409 |
| PUT | `/api/cart/items/:itemId` | Изменить количество, размер и/или цвет (`{ quantity?, size?, color? }`) | auth | 200 | 400, 401, 404, 409 |
| DELETE | `/api/cart/items/:itemId` | Удалить позицию | auth | 200 | 400, 401, 404 |
| DELETE | `/api/cart` | Очистить корзину | auth | 204 | 401 |

Ответы `GET`, `POST`, `PUT` и `DELETE` позиции содержат `{ items, total }`. `POST` и `PUT`
дополнительно возвращают `item` — добавленную/изменённую позицию с реальным `id`. Каждая позиция
включает выбранный `color`, сведения о товаре (`category`, `colors`, `sizes`, `variantStock`), `stock` —
сколько ещё свободно в цвете и размере позиции, и `createdAt`.

Остаток ведётся отдельно для каждого сочетания цвета и размера. Добавление в корзину бронирует товар:
свободный остаток этого варианта сразу уменьшается для всех покупателей, удаление позиции и очистка
корзины возвращают его на склад, смена цвета, размера или количества в `PUT` переносит бронь. `POST`
и увеличение количества или смена варианта в `PUT` возвращают 409 («Доступно только N шт. цвета «…»
размера M», «В корзине уже N из M доступных …», «Товара цвета «…» размера M нет на складе»), если свободного остатка не хватает (уменьшать количество можно всегда). `PUT` также возвращает 409, если позиция с выбранным
размером и цветом уже есть в корзине. Позиции заказа хранят `color` и возвращают `category` товара. При оформлении заказа
остаток повторно не списывается: товар уже забронирован корзиной.

### Заказы

| Метод | Маршрут | Назначение | Доступ | Успех | Ошибки |
|---|---|---|---|---|---|
| GET | `/api/orders` | Список заказов, `?status=&customer=` (для `user` — только свои) | auth | 200 | 401 |
| GET | `/api/orders/:id` | Заказ по ID (чужой заказ для `user` → 404) | auth | 200 | 400, 401, 404 |
| POST | `/api/orders` | Оформить заказ из своей корзины (`customer.email` по умолчанию берётся из токена) | auth | 201 | 400, 401 |
| PUT | `/api/orders/:id` | Полное обновление заказа | admin | 200 | 400, 401, 403, 404 |
| PATCH | `/api/orders/:id/status` | Смена статуса | admin | 200 | 400, 401, 403, 404 |
| DELETE | `/api/orders/:id` | Удалить заказ | admin | 204 | 400, 401, 403, 404 |

Допустимые статусы заказа: `new`, `paid`, `shipped`, `delivered`, `cancelled`.

## Формат ответов

Успешный ответ:

```json
{ "data": { "id": 1, "title": "Футболка Oversize", "price": 39.9 } }
```

Ответ с ошибкой:

```json
{
  "error": {
    "status": 400,
    "message": "Отсутствуют обязательные поля",
    "details": ["size", "quantity"]
  }
}
```

Поле `details` присутствует не всегда — только когда есть уточняющая информация.

## Примеры запросов

Регистрация и вход:

```bash
curl -i -X POST http://localhost:3000/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{"email":"ivan@example.com","password":"secret12"}'

curl -s -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"ivan@example.com","password":"secret12"}'
# {"data":{"token":"eyJhbGciOi...","tokenType":"Bearer","expiresIn":"1h","user":{...}}}
```

Профиль текущего пользователя:

```bash
curl -i http://localhost:3000/api/profile -H "Authorization: Bearer $TOKEN"
```

Добавление товара в корзину:

```bash
curl -i -X POST http://localhost:3000/api/cart/items \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d '{"productId":2,"size":"L","quantity":2}'
```

Оформление заказа:

```bash
curl -i -X POST http://localhost:3000/api/orders \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d '{"customer":{"name":"Иван Петров","address":"г. Минск, ул. Независимости, 25"}}'
```

Смена статуса (только администратор):

```bash
curl -i -X PATCH http://localhost:3000/api/orders/1/status \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $ADMIN_TOKEN" \
  -d '{"status":"paid"}'
```

Заголовок `Content-Type: application/json` обязателен, иначе `express.json()` не разберёт тело запроса.

## Тестирование

### Автоматические тесты (Jest + supertest)

```bash
npm run test:db         # PostgreSQL на 127.0.0.1:5433 и MongoDB на 127.0.0.1:27018, данные только в памяти
npm test                # или npm run test:coverage — с отчётом о покрытии (папка coverage/)
npm run test:db:stop
```

Тесты лежат в папке `tests/` и покрывают весь серверный код: регистрацию и вход, проверку JWT
(без токена, испорченный, чужой, истёкший), CRUD товаров, корзины и заказов в PostgreSQL и MongoDB,
отзывы, управление пользователями, отказ обычному пользователю в админских операциях (403),
`/health`, CORS, Socket.IO (чат, поддержка, присутствие, уведомления) и валидаторы.

Тесты очищают базы, поэтому работают только с базами, в имени которых есть `test`. Адреса можно
переопределить переменными `TEST_DATABASE_URL` и `TEST_MONGO_URI`.

### Ручная проверка API

Файл `requests.http` содержит готовый набор запросов, включая негативные сценарии
(несуществующий ID, недоступный размер, запрос без токена → 401, действие покупателя
в админском маршруте → 403). Токены из запросов входа автоматически подставляются
в последующие запросы через переменные `{{userToken}}` и `{{adminToken}}`. Для запуска установите
расширение REST Client в VS Code и используйте ссылку `Send Request` над каждым блоком.

Альтернативно — Postman, Insomnia или curl.

## MongoDB (лаб. №26)

### Подключение

1. Создайте бесплатный кластер M0 в MongoDB Atlas, пользователя БД и разрешите доступ со своего IP
   (Network Access). Либо установите MongoDB Community Edition локально, либо запустите её
   в Docker отдельным контейнером (данные хранятся в томе `clothing-mongo-data`):

   ```bash
   docker run -d --name clothing-mongo --restart unless-stopped -p 27017:27017 -v clothing-mongo-data:/data/db mongo:7
   docker stop clothing-mongo   # остановить (данные в томе сохраняются)
   ```

   С лаб. №28 файл `docker-compose.yml` запускает всё приложение целиком, см. [Docker (лаб. №28)](#docker-лаб-28).
2. Добавьте строку подключения в `.env`:

   ```
   MONGO_URI=mongodb+srv://<user>:<password>@<cluster>.mongodb.net/clothing_store?retryWrites=true&w=majority
   # или локально: MONGO_URI=mongodb://127.0.0.1:27017/clothing_store
   ```

3. Заполните коллекции тестовыми товарами (коллекции `products`, `carts`, `orders` очищаются):

   ```bash
   npm run mongo:seed
   ```

4. Запустите сервер `npm run dev` — в консоли появится `MongoDB connected`. Подключение выполняется
   в `server.js` через `src/mongo/connection.js`. Если `MONGO_URI` не задана или кластер недоступен,
   PostgreSQL-часть работает, а маршруты `/api/mongo/*` отвечают `503`.

Аутентификация общая: JWT выдаётся `POST /api/auth/login` (пользователи хранятся в PostgreSQL),
поле `userId` в документах MongoDB — это `id` пользователя из токена.

### Документная модель

```
src/mongo/
├── connection.js            mongoose.connect, middleware requireMongo (503 без подключения)
├── models/
│   ├── Product.js           товар + массив tags + вложенные отзывы reviews[]
│   ├── Cart.js              одна корзина на пользователя, позиции items[] внутри документа
│   └── Order.js             заказ + вложенный customer + items[] + statusHistory[]
├── controllers/             CRUD на методах Mongoose
└── routes.js                маршруты /api/mongo/*
```

Пример документа заказа (вместо строк в двух таблицах `Orders` и `OrderItems` — один документ):

```json
{
  "_id": "6729f0c2a1b2c3d4e5f60789",
  "userId": 2,
  "customer": { "name": "Иван Петров", "email": "ivan@example.com", "phone": "", "address": "г. Минск" },
  "items": [
    { "_id": "6729f0c2a1b2c3d4e5f6078a", "product": "6729ef01a1b2c3d4e5f60001", "title": "Футболка Oversize", "size": "M", "price": 39.9, "quantity": 2 }
  ],
  "total": 79.8,
  "status": "paid",
  "statusHistory": [
    { "status": "new", "changedAt": "2026-11-04T10:00:00.000Z" },
    { "status": "paid", "changedAt": "2026-11-04T10:05:00.000Z" }
  ]
}
```

| PostgreSQL (Sequelize) | MongoDB (Mongoose) |
|---|---|
| Таблицы `CartItems` с внешними ключами `userId`, `productId` | Коллекция `carts`: один документ на пользователя с массивом `items` |
| `Orders` + `OrderItems`, `JOIN` через `include` | Один документ `orders` с вложенными `customer` и `items` |
| Отзывы потребовали бы таблицу `Reviews` | Массив поддокументов `reviews` в товаре |
| Колонка `sizes` типа JSON | Нативный массив `sizes: [String]`, поиск `{ sizes: "M" }` |
| Транзакции `sequelize.transaction` с блокировкой строк | Атомарные операции над одним документом (`$inc`, `$push`, `$pull`, позиционный `$`) |

### Эндпоинты `/api/mongo`

| Метод | Маршрут | Назначение (метод Mongoose) | Доступ |
|---|---|---|---|
| GET | `/api/mongo/products` | Каталог, `?category=&size=&tag=&maxPrice=&search=&limit=&offset=` (`find().sort().skip().limit()`) | — |
| GET | `/api/mongo/products/:id` | Товар по ObjectId (`findById`) | — |
| POST | `/api/mongo/products` | Создать товар (`create`) | admin |
| PUT | `/api/mongo/products/:id` | Обновить товар (`findByIdAndUpdate`, `runValidators`) | admin |
| DELETE | `/api/mongo/products/:id` | Удалить товар (`findByIdAndDelete`) и убрать его из всех корзин (`updateMany` + `$pull`); возвращает удалённый документ | admin |
| POST | `/api/mongo/products/:id/reviews` | Добавить отзыв `{ rating, comment }` (`$push` во вложенный массив) | auth |
| DELETE | `/api/mongo/products/:id/reviews/:reviewId` | Удалить свой отзыв (admin — любой) (`$pull`) | auth |
| GET | `/api/mongo/cart` | Корзина с `populate('items.product')` и суммой `total` (virtual) | auth |
| POST | `/api/mongo/cart/items` | Добавить `{ productId, size, quantity }`: если позиция уже есть — `$inc` по `items.$.quantity`, иначе `$push` (upsert корзины) | auth |
| PATCH | `/api/mongo/cart/items/:itemId` | Изменить `{ quantity }` через позиционный оператор `$set: { "items.$.quantity" }` | auth |
| DELETE | `/api/mongo/cart/items/:itemId` | Удалить позицию (`$pull`) | auth |
| DELETE | `/api/mongo/cart` | Очистить корзину | auth |
| GET | `/api/mongo/orders` | Заказы, `?status=&customer=` (поиск по вложенному полю `customer.name`); `user` — только свои | auth |
| GET | `/api/mongo/orders/stats` | Агрегация: заказы и выручка по статусам, топ-5 товаров (`$match`, `$unwind`, `$group`, `$sort`, `$limit`) | admin |
| GET | `/api/mongo/orders/:id` | Заказ с `populate('items.product')` | auth |
| POST | `/api/mongo/orders` | Оформить заказ из корзины `{ customer: { name, address, phone? } }`, атомарно списать остаток (`$inc` с условием `stock >= quantity`) | auth |
| PUT | `/api/mongo/orders/:id` | Полное обновление `{ customer, items, status }` (`findByIdAndUpdate`) | admin |
| PATCH | `/api/mongo/orders/:id/status` | Смена статуса + запись в `statusHistory` (`$set` + `$push`) | admin |
| DELETE | `/api/mongo/orders/:id` | Удалить заказ (`findByIdAndDelete`), в ответе — удалённый документ | admin |

Ошибки Mongoose обрабатываются в `src/middleware/errorHandler.js`: `ValidationError` и `CastError` → 400,
дубликат ключа (`E11000`) → 409. Некорректный ObjectId в URL → 400. Готовые запросы — в разделе
«MongoDB (лаб. №26)» файла `requests.http`.

## Реальное время: Socket.IO (лаб. №27)

Socket.IO работает на том же порту, что и REST API: `server.js` создаёт `http.createServer(app)`
и подключает к нему `createSocketServer` из `src/realtime/socket.js`.

### Запуск и проверка

1. Запустите PostgreSQL и MongoDB (`docker compose up -d`), затем сервер: `npm run dev`.
   MongoDB нужна для истории чата; без неё чат работает, но сообщения не сохраняются.
2. Запустите клиент: `cd client && npm run dev`, откройте `http://localhost:5173`.
3. Откройте второе окно в режиме инкогнито или другом браузере. В одном войдите покупателем,
   в другом — администратором (`admin@shop.local` / `Admin123!`). Токен хранится в `localStorage`,
   поэтому два обычных окна одного браузера будут одним и тем же пользователем.
4. Что проверить:
   - уведомления «… подключился» / «… отключился» и список «В сети» в чате;
   - чат «Поддержка магазина»: покупатель пишет, администратор получает уведомление
     и выбирает диалог в списке комнат; индикатор «печатает…»; отметка ✓ — сервер подтвердил получение;
   - перезагрузка страницы — история диалога подгружается из MongoDB (коллекция `messages`);
   - покупатель оформляет заказ → у администратора появляется уведомление и заказ в списке,
     в каталоге обоих окон уменьшается остаток;
   - покупатель добавляет товар в корзину → на всех открытых страницах этого товара сразу уменьшается
     остаток выбранного цвета и размера, закончившиеся цвет и размер перечёркнуты;
   - администратор меняет статус заказа → покупатель получает уведомление, статус обновляется без перезагрузки;
   - остановка сервера → статус «переподключение…», после запуска — «Соединение восстановлено».

### Устройство

| Файл | Назначение |
|---|---|
| `src/realtime/socket.js` | Сервер Socket.IO: проверка JWT при подключении, присутствие, комнаты, история, typing, ack, rate limit |
| `src/realtime/notifier.js` | Отправка событий из REST-контроллеров (заказы, остатки) |
| `src/mongo/models/Message.js` | Mongoose-модель сообщения, история и агрегация списка диалогов |
| `client/src/realtime/` | Подключение `socket.io-client`, контекст и хук `useSocketEvent` |
| `client/src/hooks/useChat.js`, `components/SupportChat.jsx` | Чат с комнатами |
| `client/src/hooks/useOrders.js`, `components/OrdersPanel.jsx` | Оформление заказов и живые статусы |

Аутентификация: клиент передаёт JWT в `io(url, { auth: { token } })`, middleware `io.use` проверяет
подпись тем же `JWT_SECRET`, что и REST. Без токена или с недействительным токеном подключение
отклоняется с ошибкой `unauthorized`, и клиент выходит из аккаунта.

Комнаты:

| Комната | Кто входит |
|---|---|
| `general` | Общий чат, любой вошедший пользователь |
| `support:<userId>` | Диалог покупателя с поддержкой: сам покупатель и любой администратор |
| `user:<userId>` | Служебная, сервер добавляет автоматически: личные уведомления о заказах |
| `admins` | Служебная, все администраторы: уведомления о новых заказах и обращениях |

События клиент → сервер (с подтверждением `ack`, кроме `chat:typing`):

| Событие | Данные | Ответ |
|---|---|---|
| `chat:join` | `{ room }` | `{ room, messages, persisted }` — последние 50 сообщений из MongoDB |
| `chat:leave` | `{ room }` | `{ ok }` |
| `chat:message` | `{ room, text }` | `{ ok, message }` или `{ error }` |
| `chat:typing` | `{ room, isTyping }` | — |
| `support:dialogs` | `{}` | `{ dialogs }` — список диалогов поддержки (только admin) |

События сервер → клиент:

| Событие | Кому | Когда |
|---|---|---|
| `presence:list` | подключившемуся | Список пользователей в сети |
| `presence:joined` / `presence:left` | всем, кроме него (`socket.broadcast.emit`) | Пользователь открыл первую или закрыл последнюю вкладку |
| `chat:message` | комнате (`io.to(room)`) | Новое сообщение |
| `chat:system` | комнате, кроме отправителя | Пользователь вошёл в комнату / вышел из неё |
| `chat:typing` | комнате, кроме отправителя | Пользователь печатает / перестал |
| `support:activity` | администраторам вне диалога | Покупатель написал в поддержку |
| `support:reply` | покупателю вне диалога | Поддержка ответила |
| `order:created` / `order:updated` / `order:deleted` | владельцу заказа и администраторам | `POST /api/orders`, смена статуса, `PUT`, `DELETE` |
| `cart:changed` | покупателю, у которого в корзине был удалённый вариант | `PUT /api/products/:id` убрал цвет или размер; `{ productId, message }`, клиент перезагружает корзину |
| `colors:changed` | всем (`io.emit`) | Появился новый цвет; полный список цветов с оттенками |
| `products:stock` | всем (`io.emit`) | `[{ id, stock, variantStock }]` после изменения корзины, заказа или правки товара |

Ограничения: сообщение до 1000 символов, не больше 5 сообщений за 5 секунд с одного соединения
(иначе `ack` возвращает ошибку), размер пакета — до 100 КБ (`maxHttpBufferSize`). Пользователь из
`support:<id>` может войти только в свой диалог, администратор — в любой.

## Docker (лаб. №28)

Всё приложение — React-клиент, API, PostgreSQL и MongoDB — запускается в контейнерах одной командой.

### Запуск

1. Установите Docker Desktop и запустите его.
2. Создайте `.env` из `.env.example` (или дополните существующий). Для Docker обязательны
   `JWT_SECRET` и `POSTGRES_PASSWORD`; `POSTGRES_USER`, `POSTGRES_DB`, порты и реестр — по желанию.
3. Соберите образы и запустите:

   ```bash
   docker compose up --build -d
   ```

4. Проверьте:

   | Адрес | Что |
   |---|---|
   | http://localhost | Сайт (React-клиент через nginx) |
   | http://localhost:5000/health | Состояние backend: `{"status":"ok","postgres":"up","mongo":"up",...}` |
   | http://localhost:5000/api/products | API напрямую, минуя nginx |

   Вход: `admin@shop.local` / `Admin123!` (создаётся сидом) или зарегистрируйте нового пользователя.

```bash
docker compose ps                     # контейнеры и их состояние (healthy)
docker compose logs -f backend        # логи backend
docker compose exec backend sh        # оболочка внутри контейнера
docker compose exec backend npm run mongo:seed            # тестовые товары в MongoDB (/api/mongo)
docker compose exec postgres psql -U shop clothing_store  # консоль PostgreSQL
docker compose exec mongo mongosh clothing_store          # консоль MongoDB
docker compose down                   # остановить (данные в томах сохраняются)
docker compose down -v                # остановить и удалить данные
```

### Файлы

| Файл | Назначение |
|---|---|
| `Dockerfile` | Образ backend: многоэтапная сборка (`deps` → `prod-deps` → `migrate`, `runtime`), только production-зависимости в итоговом образе, запуск от пользователя `node`, `HEALTHCHECK` по `/health` |
| `client/Dockerfile` | Образ frontend: этап `builder` (node, `npm run build`) → `nginx:alpine` только со статикой из `dist` |
| `client/nginx.conf` | Раздача SPA, кеширование `/assets`, reverse-proxy `/api/` и `/socket.io/` (WebSocket) на backend |
| `docker-compose.yml` | Сервисы `postgres`, `mongo`, `migrate`, `backend`, `frontend`, тома и сети |
| `.dockerignore`, `client/.dockerignore` | Исключают `node_modules`, `.env`, `.git` из контекста сборки |
| `src/health.js` | `GET /health`: 200, если PostgreSQL доступна, иначе 503; состояние MongoDB |

### Устройство

```
браузер ──:80──► frontend (nginx) ──/api, /socket.io──► backend:3000 ──► postgres:5432
                                                          ▲    └──────► mongo:27017
браузер ──:5000─────────────────────────────────────────┘
          frontend-net                                   backend-net (internal)
```

| Сервис | Образ | Порт на хосте | Особенности |
|---|---|---|---|
| `postgres` | `postgres:16-alpine` | — | том `pgdata`, healthcheck `pg_isready` |
| `mongo` | `mongo:7` | — | том `mongodata`, healthcheck `ping` |
| `migrate` | `Dockerfile` (цель `migrate`) | — | `sequelize-cli db:migrate` и `db:seed:all`, затем завершается |
| `backend` | `Dockerfile` (цель `runtime`) | 5000 → 3000 | стартует после `service_healthy` баз и `service_completed_successfully` миграций; том `uploads` для загруженных фото |
| `frontend` | `client/Dockerfile` | 80 → 80 | стартует, когда backend `healthy` |

Дополнительные требования, которые реализованы:

- **Переменные окружения из `.env`** — секреты и пароли не записаны в `docker-compose.yml`; без
  `JWT_SECRET` или `POSTGRES_PASSWORD` compose не запустится (`${VAR:?сообщение}`).
- **Healthcheck backend** — эндпоинт `/health` и `HEALTHCHECK` в `Dockerfile`.
- **Healthcheck баз данных** с `depends_on: condition: service_healthy`.
- **Reverse-proxy nginx** — сайт и API на одном адресе, без CORS; WebSocket проксируется с заголовками `Upgrade`.
- **Изоляция сетей** — базы данных только во внутренней сети `backend-net` (`internal: true`), порты баз
  наружу не открыты; nginx не имеет доступа к базам.

Сиды PostgreSQL запускаются один раз: выполненные записываются в таблицу `SequelizeData`
(`seederStorage` в `config/config.js`). Подключение к MongoDB повторяется каждые 5 секунд,
пока база не станет доступна. По `docker stop` (сигнал `SIGTERM`) сервер закрывает соединения и завершается.

### Доступ к образам (Docker Hub в РБ)

Образы берутся из Docker Hub по стандартным именам (`node:22-alpine`, `nginx:1.27-alpine`,
`postgres:16-alpine`, `mongo:7`). Доступ к Docker Hub обеспечен через VPN-прокси: Docker Desktop
использует системный прокси Windows (Settings → Resources → Proxies), проверка — `docker info`
(строки `HTTP Proxy`/`HTTPS Proxy`) и `docker pull node:22-alpine`.

Если Docker Hub недоступен, можно подключить зеркало — имена образов в файлах менять не нужно,
Docker сам скачивает их через зеркало. Docker Desktop → Settings → Docker Engine
(или `/etc/docker/daemon.json` в Linux), затем Apply & restart:

```json
{ "registry-mirrors": ["https://mirror.gcr.io", "https://dockerhub.timeweb.cloud"] }
```

### Локальная разработка без Docker

`npm run dev` и `npm run dev` в `client/` работают как раньше: строки `DATABASE_URL` и `MONGO_URI` из `.env`
используются только локально, в контейнерах адреса баз задаются в `docker-compose.yml` (хосты `postgres`
и `mongo`). Backend в Docker слушает порт 5000 хоста, поэтому не конфликтует с локальным сервером на 3000.

## CI/CD (GitHub Actions)

Файл `.github/workflows/ci.yml` запускается при каждом push и pull request:

| Задача | Что делает |
|---|---|
| Сервер — тесты | `npm ci` и `npm run test:coverage` с PostgreSQL и MongoDB в качестве сервисов |
| Клиент — линт и сборка | `npm ci`, `npm run lint` (oxlint), `npm run build` в папке `client/` |
| Docker — сборка образов | проверка `docker-compose.yml` и сборка образов backend, migrate и frontend (после успешных первых двух задач) |

Развёртывание выполняют сами хостинги: Render и Netlify пересобирают приложение при push
в подключённую ветку, поэтому отдельный шаг деплоя в workflow не нужен.

## Деплой

Используются бесплатные сервисы без Heroku и Vercel (см. приложение Г к курсовой):

| Часть | Сервис | Конфигурация |
|---|---|---|
| Клиент (React) | Netlify | `netlify.toml` |
| Сервер (Express + Socket.IO) | Render, Web Service (free) | `render.yaml` |
| PostgreSQL | Render PostgreSQL (free) | `render.yaml` |
MongoDB в публичном деплое не используется: магазин (каталог, корзина, заказы, пользователи) работает
на PostgreSQL. Без `MONGO_URI` маршруты `/api/mongo/*` отвечают 503, а чат работает, но не хранит историю.
Чтобы подключить MongoDB, укажите в `MONGO_URI` строку подключения к любому доступному серверу MongoDB.

### 1. Render (сервер и PostgreSQL)

1. Dashboard → New → Blueprint, выберите этот репозиторий. Render прочитает `render.yaml` и создаст
   базу `mybasket-db` и веб-сервис `mybasket-api`.
2. Заполните переменные, помеченные в `render.yaml` как `sync: false`: `CORS_ORIGIN`
   (адрес сайта на Netlify, можно указать позже), `ADMIN_PASSWORD`, `DEMO_USER_PASSWORD`.
   `MONGO_URI` оставьте пустым.
3. При сборке выполняются `npm ci` и `npm run db:deploy`: миграции и сиды. Выполненные сиды
   запоминаются в таблице `SequelizeData`, поэтому повторный деплой не дублирует данные.
   Отдельная pre-deploy команда на бесплатном тарифе Render недоступна.
4. Проверьте `https://mybasket-api.onrender.com/health` (имя сервиса может отличаться).

Ограничения бесплатного тарифа Render: сервис засыпает после 15 минут без запросов, и первый
запрос после этого идёт до минуты. Бесплатная PostgreSQL ограничена 1 ГБ, не резервируется
и удаляется через 30 дней после создания. Перед защитой откройте сайт заранее, чтобы сервер проснулся.

### 2. Netlify (клиент)

1. Add new site → Import an existing project, выберите этот репозиторий. Настройки сборки
   берутся из `netlify.toml`: папка `client`, команда `npm run build`, публикуется `dist`.
2. В Site configuration → Environment variables задайте `VITE_API_URL=https://<сервис>.onrender.com/api`.
3. После первой сборки укажите адрес сайта (`https://<сайт>.netlify.app`) в `CORS_ORIGIN` на Render.

Правило `/* → /index.html` в `netlify.toml` нужно для React Router: без него прямой переход
на `/cart` или обновление страницы вернули бы 404.

### Переменные окружения

Сервер (`.env` локально, Environment на Render):

| Переменная | Обязательна | Описание |
|---|---|---|
| `DATABASE_URL` | да | строка подключения к PostgreSQL |
| `JWT_SECRET` | да | секрет подписи JWT; на Render генерируется автоматически |
| `JWT_EXPIRES_IN` | нет | срок жизни токена, по умолчанию `1h` |
| `MONGO_URI` | нет | строка подключения к MongoDB; без неё `/api/mongo/*` отвечает 503, а история чата не сохраняется |
| `CORS_ORIGIN` | нет | разрешённые адреса клиента через запятую; по умолчанию localhost на любом порту |
| `DB_SSL` | нет | `false` отключает SSL к PostgreSQL в production (Docker, внутренняя сеть Render) |
| `PORT` | нет | порт сервера, по умолчанию 3000; Render задаёт его сам |
| `UPLOAD_DIR` | нет | каталог для фото, загруженных из админки; по умолчанию `uploads/` в корне проекта |
| `NODE_ENV` | нет | `production` включает SSL к БД и учёт выполненных сидов |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | нет | администратор, которого создаёт сид; для публичного деплоя задайте свой пароль |
| `DEMO_USER_EMAIL`, `DEMO_USER_PASSWORD` | нет | тестовый покупатель, которого создаёт сид |

Клиент (`client/.env` локально, Environment variables на Netlify, подставляются при сборке):

| Переменная | Описание |
|---|---|
| `VITE_API_URL` | адрес API, например `https://mybasket-api.onrender.com/api`; по умолчанию `http://localhost:3000/api` |
| `VITE_SOCKET_URL` | адрес Socket.IO, если отличается от адреса API |
| `VITE_API_DELAY_MS` | искусственная задержка запросов для проверки индикаторов загрузки |

## Дальнейшее развитие

Оформление заказа из React-клиента (`POST /api/orders`), валидация на уровне схем.