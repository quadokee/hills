# Hills — состояние на 2026-12-30 (v10, вечер)

## Что это
Статический сайт премии Hills для музыки СНГ. GitHub Pages (`https://quadokee.github.io/hills/`), деплой через Actions (`main` + `workflow_dispatch`), без сборщика зависимостей: `npm run build` = `tools/build.mjs` (копирует в `dist`, проверяет JS/JSON, собирает `featured.json`).
Repo: `github.com/quadokee/hills`, push по SSH.

## Файлы
- `index.html` — главная: лого-горы с контуром, hero («Голосовать» крупнее / «Номинации» ниже на мобиле), 9 номинаций (клик → `vote.html?nom=…`), футер. Кнопки «Голосовать» ведут на `vote.html?notice=1`.
- `vote.html` — голосование: 9 слайдов, десктоп и мобильный — один экран на номинацию, листание стрелками/свайпом/клавишами. На мобиле кандидаты вертикальным списком (до 5 строк без внутреннего скролла), «Предложить» в нижней панели над «Номинировать»; на десктопе «Предложить» в шапке слайда. Кнопка «Номинировать» красится в цвет номинации (`--nom`). Дисклеймер (#voteNotice) выезжает на `?notice=1`.
- `support.html` — DonationAlerts (`/r/manageroat`) + крипта (Solana, Tron TRC-20, Ethereum ERC-20, TON, иконки из Twitch-проекта, кнопка копирования).
- `thanks.html` — благодарности (заглушка).
- `404.html` — редирект `/vote` → `vote.html`, прочее → корень репо.
- `styles.css`, `app.js`, `vote.js`, `captcha.js`, `config.js` (подключены с `?v=11` — кэш-бастинг; при правках CSS/JS поднимать версию).
- `artists.md` — ручной лайн-ап по номинациям (до 5 строк `- …` на секцию). Ключи: album, track, producer, breakout, hype, streamer, underground, favorite_album, favorite. Формат строки: `- текст`, можно `- имя | подпись | фото | 2026-05-01 | kind | albumType`.
- `data/nominees.json` — сырьё парсера (сезон), `data/lineup.json` — резолвнутый и провалидированный лайн-ап из artists.md, `data/featured.json` — итог для фронта (max 5, генерируется build), `data/artists.json` — стартовый список, `data/producers.json` — цель парсера продюсеров.
- `tools/parse_charts.py` — чарты Apple Music RU/KZ/UA/BY за 2026, Deezer-аватарки, валидация.
- `tools/resolve_artists.py` — artists.md → lineup.json: Deezer → iTunes, Genius-аватарки через `HILLS_PROXY` (og:image + проверка 200), SoundCloud oEmbed-фолбэк, фаззи-матч, валидация дат/типов, срез скобок, дедуп.
- `tools/parse_genius_producers.py` — парсер продюсеров через Genius API (нужен `GENIUS_TOKEN`).
- `tools/build.mjs` — сборка.
- `supabase/schema.sql` — таблицы seasons, nominees, write_ins, votes, вьюха vote_counts, индексы, RLS.
- `supabase/functions/genius-search`, `supabase/functions/sc-search` — Edge Function прокси (готовы к деплою).
- `package.json`, `.gitignore`, `.github/workflows/deploy.yml`.

## Номинации (9)
1. album — Альбом года (2026, только album, ≥6 треков)
2. track — Трек года (2026)
3. favorite — Любимый трек (любой год, кроме 2026)
4. favorite_album — Любимый альбом (только альбом, любой год, кроме 2026)
5. producer — Продюсер года (артисты; лайн-ап: 555kenichi, rayx, greyrock, zombiqe, akkiru1)
6. breakout — Прорыв года (артисты)
7. hype — Хайп (2026, треки)
8. streamer — Стримерский трек года (2026)
9. underground — Андеграунд-артист года (артисты; Tewiq первый)

Удалены: «Старая школа», «Бит года».

## Валидация релизов
- Стоп-слова в названии (регистронезависимо): single, remix, remix pack, sped up, slowed, instrumental, acapella, live, demo.
- 2026-номинации (album/track/hype/streamer): полная дата строго 2026-01-01..2026-12-31.
- favorite/favorite_album: валидная дата и год ≠ 2026.
- Album: kind/albumType = album, trackCount ≥ 6 (если есть).
- Проверка дублируется: `parse_charts.py`, `resolve_artists.py`, `build.mjs`, `vote.js` (загрузка, рендер, поиск, клик), Edge Function genius-search.
- Дубликаты режутся по нормализованному `название|артист` (артисты — по имени) в поиске и рендере.

## Поиск «Предложить»
- iTunes Search (limit 50, показ по 6, кнопка «Ещё»), тип строго по номинации (артист/трек/альбом), дедуп по имени (фикс для артистов — ключ по artistName).
- Genius через `geniusProxy` (хиты верифицируются через iTunes по дате/типу/стоп-словам).
- SoundCloud: oEmbed профиля (аватар артиста, CORS ок), Widget API (`scWidgetTracks`) — треки профиля по нику без CORS, api-v2 через `soundcloudClientId` (в config прописан публичный) или `soundcloudProxy`.
- Внешние ссылки в строке результата: артисты → Genius (`genius.com/artists/<имя>`), SC-треки → SoundCloud (permalink/поиск), Genius-треки → Genius, iTunes → поиск Spotify.
- Аватарки артистов: Genius og:image (приоритет) → Deezer picture_xl (JSONP в поиске) → iTunes → SoundCloud.

## Голосование и антибот
- Голоса: cookie `hills_votes_v3` + localStorage; кастомные/счётчики/промо — localStorage. Тестовый режим, Supabase ещё не подключён.
- После «Номинировать» → капча-слайдер (30 мин сессии; опционально Cloudflare Turnstile по `turnstileKey`) → переход к следующей номинации от проголосованной.
- Ротация `maybePromote`: порог `rotateThreshold`, случайный кандидат взвешенно по голосам заменяет случайный слот.
- Дисклеймер: `vote.html?notice=1` → окно «Перед голосованием» (инлайн z-index 2, подложка z-index 0).

## Что дальше
- ARCHITECT заполняет artists.md; после правок: `HILLS_PROXY=http://127.0.0.1:20171 python3 tools/resolve_artists.py && npm run build` (прокси нужен для Genius-аватарок; без прокси — Deezer/iTunes/SC).
- Пуш: `git add . && git commit -m "..." && git push`; при правке CSS/JS поднять `?v=12` в html (кэш Pages).
- Подключить Supabase: применить `supabase/schema.sql`, задеплоить `genius-search`/`sc-search`, перенести голоса/кастомы с cookie на таблицы, заполнить `geniusProxy`/`soundcloudProxy`, прогнать `parse_genius_producers.py` с `GENIUS_TOKEN`, ротацию и подсчёт голосов убрать в Edge Function.
- Опционально: Cloudflare Turnstile (`turnstileKey`), кастомный домен (hillsnominate.io не куплен/DNS нет; бесплатно — только github.io или is-a.dev/Cloudflare Pages).
- Раздел Twitch — позже.
