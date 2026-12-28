# Номер без ключа · эксперимент для следующего релиза

**Не подключён к 0.1.14.** Файлы комнаты самостоятельны; текущий production Game, app.js, редактор, звуковая режиссура и сценарии не менялись.

## Действие и баланс

В вымышленном старом номере Рыбинска сторож оставляет 5 ключей, четыре замка и общий засов. На замках 1–2 видимых требования (форма кольца, длина стержня, число/тип зубьев). Каждое требование обязательно, остальные свойства не важны. Игрок распределяет ключи нажатием «ключ → замок» либо перетаскиванием; перенос между занятыми местами меняется местами, нажатие без выбранного ключа освобождает замок. Сброс и явное подтверждение; никакого бонуса за скорость. Черновик восстанавливается после обновления вкладки в пределах того же хода.

- Один ключ — не более одного замка. На один замок можно оставить пустое место.
- 60 очков за каждый совместимый ключ. 240/4 — спасение; 180/3 не возвращает тепло.
- Все 2–8 игроков получают те же видимые условия, но отвечают независимо. Замёрзший и тёплый гость решают одинаково.
- 12 вариантов — разные неизоморфные графы соответствия, а не разные названия одной задачи. Перемешивание формы/положения сохраняет граф.
- В каждом варианте один полный расклад, минимум два первоначально неоднозначных замка, минимум один вынужденный. Повторное исключение вынужденного ключа решает всё без угадывания. Лишний ключ совпадает с отдельными отметками не менее двух замков, но не проходит ни один целиком.
- Случайная инъективная полная раскладка проходит с шансом 1/120; это не лотерея, а короткая дедукция. Проверка 1200 сидированных перестановок, всех допустимых частичных раскладок и всех размеров компании 2–8.
- На ТВ демонстрируется **лучшая реально отправленная попытка**, при равенстве — порядок мест. Пустой таймаут не становится выдуманной попыткой. Если никто не открыл всё, общий засов остаётся закрытым; после четырёх проверок показывается правильная связка как пояснение, не как подменённый успешный результат.

## Арт и постановка

Новая широкая деревянная доска и отдельная латунная накладка замка, оригинальные generated assets (built-in imagegen, transparent). Источники сгенерированы для проекта, третьи стороны не использованы. `prop-keylock-board.webp`, `prop-keylock-lockplate.webp`.
Точное SVG ключа рисует кольцо, длину и зубья из тех же данных, что проверяет сервер; старая собственная латунная фактура `prop-rotary-brass.webp` используется только как материал. Отдельные слои: корпус, засов, ключ, бирка, итоговая отметка. Независимые 3 состояния каждого ключа: до вставки → вставлен → повернулся/заел. Только совпавший ключ сдвигает свой засов; общий засов уходит только при 4/4. Использованы 2–3 шаговых кадра с отрицательным серверным offset; поздний вход открывает готовое состояние, reduced motion показывает итог без промежуточного движения.

Исходный интерьер `scene-logic.webp` сохраняется как общий фон; доска — отдельный крупный план, не новый фон всей комнаты. Для будущего релиза можно сделать собственную подводку с фактическим старым номером/реальной городской локацией, если руководитель одобрит.

### Исходные задания для imagegen

1. Wide 3.2:1 empty antique aged walnut keykeeper's work board, thin brass trim, four corner screws, tiny ledge, frontal orthographic, warm tungsten, no locks/keys/text, transparent alpha, original painterly Russian 1979 hotel setting.
2. Wide isolated 2:1 antique brass rim-lock faceplate, oxidized gold, four slotted screws, circular keyhole escutcheon right of center, blank left for independent moving bolt, frontal orthographic, transparent, no keys/text/bolt.

## Интеграция в кандидат v0.1.15 (не опубликован)

- `src/keylock-room.mjs`: KEYLOCK_ROOM (id logic), KEYLOCK_VARIANTS (12), createKeyLock(v,rng), keyLockPublic(data), validateKeyLockAnswer(data,value), resolveKeyLock(data,answers,players). Ответ — массив из 4 id ключа или null; повтор/незнакомый id/невалидный тип отвергнуты. `result.meta.witness` — лучшая отправленная раскладка; `result.meta.solution` доступен **только** после выдачи результата.
- `public/keylock-ui.js`: keyLockTv(s,{avatar,clock,count,nextHint}), keyLockPhone(s), bindKeyLockPhone(s,{submit}). Встроено вместо старой ветки logic MCQ. `public/keylock.css`. Каст встроенный, generic cast скрывается только в этой комнате.
- Game: logic → createKeyLock; publicState explicit allowlist; validate; resolve dispatch вместе с kitchen/snowball/garland, существующая heat/effects механика неизменна. В editor room registry заменить metadata/variant list. Боты, demo.mjs, record-playtest.py, проверка тепла и browser/reference fixtures переведены на видимые признаки. Боты с разным skill перебирают только публичные совместимости, без доступа к верному ответу в скрытом состоянии.
- Новые четыре реплики Qwen проверены по модельной версии, SHA аудио и текста, декодированию и длительности; строгий verifier 118 + 341. Озвучка правила объясняет критерий. Результат виден с 1450 мс, два коротких материальных звука (латунный поворот / сухой упор) привязаны к фактическому положению ключа и игроку-свидетелю; пустой слот не звучит. Существующий саундтрек и 15 предыдущих материальных эффектов не изменены.

## Проверка

`node --test tests/keylock-room.test.mjs`. `scripts/keylock-layout.py` copies current production source into a temporary directory, links existing art/dependencies read-only, and runs unmodified server and `/tv`, `/join`; no injected integration wiring. Run `CHROMIUM_PATH=/path/to/chromium python scripts/keylock-layout.py` (npm deps installed). `KEYLOCK_LIVE_ONLY=1` for the live touch/reload check only.
- Browser: 5 and 8 live guests, real phone tap/swap/clear, CDP touch drag, HTTP malformed assignment rejection, authoritative success/partial; 390x844 and 320x568. Additional 8-player fixture from actual Game state; wrong/partial and staged release, four TV sizes (1920x1080,1920x1200,1280x720,800x600). Checks stage overflow, all actors real non-zero size, board/text geometry, actual lock state.
- Previous defects found/fixed: avatar row collapsed, rotated key bow overlapped status text, status exposed before key reveal, narrow screen overlong. Hardware now exact aspect and adjusted key pivot/turn; compact phone readable.
- Script-generated images in local output/ are review evidence, not release artifacts. Human playtest and actual Windows/AV still unverified.
