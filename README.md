# Бронирование аудиторий

Два независимых стенда для одного учебного дня. В каждом nginx отдаёт сборку React и передаёт /api/ в BFF (Express). У каждого проекта своя база PostgreSQL 17 и свои тома. Режим pg показывает ручное переключение. Режим auth проверяет права через две реплики Keycloak 26.3.3.

Нужны Docker с Linux-контейнерами и Compose v2, интернет для первой сборки. Сначала выполните `python setup.py` из каталога проекта (Python 3.10+). Скрипт один раз создаст локальные пароли и рабочую папку run. Запишите пароль из вывода. Перейдите в неё командой `cd run`. Все дальнейшие команды выполняются в run. Повторный запуск setup.py покажет тот же учебный пароль. Сохраните папку run, пока существуют тома баз. В PowerShell вместо `docker compose -p rooms-pg -f compose.yaml -f pg.yaml` удобно писать `.\lab.ps1 pg`, для второго стенда — `.\lab.ps1 auth`. Если запуск скриптов запрещён, используйте полные команды ниже. Для тестов нужен Python 3.10+ без сторонних пакетов.

## 1. Переключение PostgreSQL

```sh
docker compose -p rooms-pg -f compose.yaml -f pg.yaml up -d --build
docker compose -p rooms-pg -f compose.yaml -f pg.yaml ps
docker compose -p rooms-pg -f compose.yaml -f pg.yaml exec db psql -U postgres rooms -c "select application_name,state,sync_state from pg_stat_replication"
```

Дождитесь строки copy, streaming, async. Откройте http://localhost:8081 и займите аудиторию 301 на 09:30 или выполните на свободной паре `python check.py pg --keep` (201 и 409). Без --keep тест отменяет созданную бронь. Проверьте копию записи и только после появления строки остановите основной сервер.

```sh
docker compose -p rooms-pg -f compose.yaml -f pg.yaml exec standby psql -U postgres rooms -c "select * from bookings"
docker compose -p rooms-pg -f compose.yaml -f pg.yaml stop db
docker compose -p rooms-pg -f compose.yaml -f pg.yaml ps -a
```

Убедитесь, что db остановлен. Нажмите «Обновить». Приложение выдаст сообщение о недоступности (HTTP 503). До повышения standby работает только на чтение, BFF намеренно пропускает такие узлы.

```sh
docker compose -p rooms-pg -f compose.yaml -f pg.yaml exec standby pg_ctl promote -D /var/lib/postgresql/data
docker compose -p rooms-pg -f compose.yaml -f pg.yaml exec standby psql -U postgres rooms -c "select pg_is_in_recovery(),id,room,slot from bookings"
```

Ожидается f и прежний id. Обновите страницу, проверьте надпись «БД standby» и займите 302 на 11:10. При первом обращении возможен 503 из-за ожидания подключения. В этом случае ещё раз нажмите «Обновить». BFF запоминает доступный узел. Повторять запрос на запись после разрыва связи следует только после проверки результата.

**После повышения нельзя запускать старую db или делать обычный up на тех же томах.** Получатся два независимых узла записи. Для повторения опыта на одноразовых данных выполните следующую команду. Она удаляет обе базы именно этого стенда. Если данные нужны, предварительно сохраните их через pg_dump с действующего узла.

```sh
docker compose -p rooms-pg -f compose.yaml -f pg.yaml down -v
```

Затем повторите запуск. В реальной системе бывший основной узел пересобирают с нового основного. В стенде нет Patroni и автоматического выбора лидера.

## 2. Проверка прав

```sh
docker compose -p rooms-auth -f compose.yaml -f auth.yaml up -d --build
docker compose -p rooms-auth -f compose.yaml -f auth.yaml ps
docker compose -p rooms-auth -f compose.yaml -f auth.yaml logs kc2
python check.py auth
```

Запуск последовательный, дождитесь healthy у kc1 и kc2. В журнале kc2 найдите ISPN000094 и два узла в списке. Откройте именно http://localhost:8082, адрес входит в разрешённые URI. Нажмите «Войти через Keycloak». Пароль обеих учебных записей выводится при запуске setup.py. В разных профилях браузера войдите как student и manager. Студент отменяет свои записи, диспетчер (роль dispatcher) — любые. После изменения расписания во втором окне нажмите «Обновить». По истечении токена войдите повторно.

Тест на свободной паре 301 в 09:30 проверяет отсутствие сеанса (401), вход обоих пользователей (200), создание (201), запрет чужой отмены (403), отмену своей и чужой брони диспетчером (204). Для проверки отказа выполните

```sh
docker compose -p rooms-auth -f compose.yaml -f auth.yaml stop kc1
python check.py auth
docker compose -p rooms-auth -f compose.yaml -f auth.yaml start kc1
```

Во время перестроения кластера возможна задержка. При изменении IP после пересоздания контейнеров перезапустите web. Для остановки с сохранением данных выполните `docker compose -p rooms-auth -f compose.yaml -f auth.yaml down`. Файл realm.json импортируется только при отсутствии области rooms. Команда down с флагом -v удаляет данные пользователей и брони.

## Измерения и ограничения

`node bench.cjs` в Node.js 24.16.0 выводит медиану 31 последовательного измерения в миллисекундах после прогрева. Сравниваются Argon2id и PBKDF2-HMAC-SHA512. Это отдельный тест функций, время полного входа в Keycloak следует измерять под нагрузкой.

Локальные пароли и секрет клиента хранятся в файлах run. Не передавайте этот каталог и собранные образы другим людям. Только для локального запуска. Не публикуйте порты в сети. Для рабочей системы нужны TLS, управление секретами, отказоустойчивые БД, BFF и балансировщик, общее хранилище сессий и обновления компонентов. В pg используется единый пользователь demo. Все контейнеры работают на одном компьютере.

