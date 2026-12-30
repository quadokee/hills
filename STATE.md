# Hills — состояние на 2026-12-30 (v8)

## Что это
Статический сайт премии Hills для музыки СНГ. Хостинг — GitHub Pages, без сборки и бэкенда. Supabase не подключён (голоса и заявки — локально).

## Файлы
- `index.html` — главная: hero, список 10 номинаций (ссылки на голосование), футер.
- `vote.html` — голосование: 10 слайдов, на десктопе горизонтальный слайдер со стрелками/клавиатурой/свайпом, на мобильном (`<= 760px`) вертикальные списки.
- `support.html`, `thanks.html` — донат и благодарности.
- `styles.css` — тёмная тема `#0c0b0b`, акценты: red, amber, sage, bone, clay, gold, berry, olive, copper, ivory. Без фиолетового/синего и свечений.
- `app.js` — меню-гамбургер, параллакс гор (4 хребта), reveal-анимации.
- `vote.js` — голосование, поиск «Предложить», капча, промо-механика.
- `captcha.js` — слайдер-капча; опционально Cloudflare Turnstile.
- `config.js` — `telegram`, `geniusProxy`, `soundcloudClientId`, `turnstileKey`, `rotateThreshold`.
- `data/nominees.json` — номинации сезона (обновляется парсером).
- `data/artists.json` — 36 артистов/продюсеров СНГ (стартовый список, фото — обложки Apple).
- `assets/logo.svg` — лого-горы.
- `tools/parse_charts.py` — парсер: топ-100 Apple Music RU/KZ/UA/BY, фильтр 2026, кириллица, Deezer-аватарки.
- `tools/parse_genius.py` — обогащение продюсерами/фитами через Genius API (нужен `GENIUS_TOKEN`).
- `supabase/functions/genius-search/index.ts` — Edge Function прокси Genius (для `geniusProxy`).

## Номинации (10)
album — Альбом года; favorite — Любимый трек (любой год); track — Трек года; beat — Бит года; producer — Продюсер года; breakout — Прорыв года; hype — Хайп; streamer — Стримерский трек года; underground — Андеграунд-артист года; oldschool — Старая школа.

Проверка 2026 года действует для album, track, beat, hype, streamer (и в парсере, и в поиске «Предложить», и для Genius-хитов).

## Данные сейчас (data/nominees.json)
album 12, favorite 17, track 24, beat 6, producer 6, breakout 12, hype 10, streamer 7, underground 8, oldschool 13.
Стримеры (треки 2026): Влад Раговский — «Кондиции (Слэй Кинг)», «Кентавр»; МЕЛСТРОЙ — «Game»; 5opka — «Русский Канье», «Завоз»; T2x2 — «Не Фурри»; Егорик — «Оушен».
Андеграунд: Tewiq, madk1d, Овсянкин, ЗАМАЙ, Полка, Кишлак, Слава КПСС, LIL KRYSTALLL.
Старая школа: Каспийский Груз, Кровосток, АК-47, CENTR, Триада, Смоки Мо, Каста, Типси Тип, Рем Дигга, Хамиль, Murovei, Крип-А-Крип, Гуф.

## Как это работает
- «Номинировать» → капча (слайдер, 1 раз на 30 мин сессии) → голос в cookie `hills_votes_v3` + localStorage → через 380 мс переход к следующей номинации.
- «Предложить»: поиск iTunes (лимит 50, показ по 6, кнопка «Ещё»), Genius через `geniusProxy` (если задан), SoundCloud через `soundcloudClientId` (только артисты, с проверкой имени по iTunes/Genius). Иконка Spotify в строке открывает поиск трека в Spotify. Типы проверяются строго (альбом/трек/артист).
- Кастомные варианты, счётчики и промо — localStorage. Ротация: `maybePromote()` — при пороге `rotateThreshold` случайный кандидат взвешенно по голосам заменяет случайный слот.
- Аватарки артистов — Deezer `picture_xl` (в парсере и через JSONP в поиске).

## Что осталось / дальше
- Главный список треков/номинантов на сезон собирает ARCHITECT вручную (полный список с иллюстрациями), затем подменить/дополнить `data/nominees.json`.
- Подключить Supabase (бесплатный тариф: 500 МБ БД, 1 ГБ файлов, 5 ГБ трафика): только URL и метаданные, обложки не хранить; таблицы nominees, custom_submissions, votes, unique(source, source_id).
- Задеплоить `genius-search` Edge Function и прописать `geniusProxy`; пройтись `parse_genius.py` с `GENIUS_TOKEN`.
- Ключи `soundcloudClientId` и `turnstileKey` — опционально.
- Сезонная ротация и подсчёт голосов — перенести на сервер (Edge Function) со скрытой логикой.
- Раздел Twitch — позже.
