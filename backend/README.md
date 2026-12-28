# NutriScan AI — Backend

Python-сервер на FastAPI с подключением к PostgreSQL.

## Что настроено

- FastAPI-сервер.
- Подключение к PostgreSQL через SQLAlchemy и Psycopg.
- Настройки через переменные окружения и `.env`.
- Миграции Alembic.
- Проверка работы сервера и доступности базы.

Мобильное приложение пока не подключено к этому серверу.
Таблицы приложения ещё не созданы.
Применена стартовая миграция без таблиц приложения.

## Локальная база данных

Используется PostgreSQL 18, распакованный из официального ZIP-архива.

Пути на текущем компьютере:

- Программы: `C:\Users\Admin\PostgreSQL18-extracted\pgsql`
- Данные: `C:\Users\Admin\nutriscan-pgdata`
- База: `nutriscan`
- Пользователь приложения: `nutriscan_app`
- Адрес: `127.0.0.1`
- Порт: `5432`

Эти пути могут отличаться на другом компьютере.

## Запуск PostgreSQL

В PowerShell:

```powershell
& "C:\Users\Admin\PostgreSQL18-extracted\pgsql\bin\pg_ctl.exe" -D "C:\Users\Admin\nutriscan-pgdata" -l "C:\Users\Admin\nutriscan-pgdata\server.log" -o "-h 127.0.0.1 -p 5432" start
```

Команда запускает существующее хранилище.
Не выполняйте повторно `initdb` для уже созданного хранилища.

Проверка состояния:

```powershell
& "C:\Users\Admin\PostgreSQL18-extracted\pgsql\bin\pg_ctl.exe" -D "C:\Users\Admin\nutriscan-pgdata" status
```

## Подготовка Python-окружения

Все команды ниже выполняются из папки `backend`.

При первом запуске на новом компьютере:

```powershell
py -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
```

Создайте `.env` по образцу `.env.example`.
Укажите настройки существующей базы и настоящий пароль пользователя.

Не добавляйте `.env` и `.venv` в Git.
Пароль базы не должен находиться в исходном коде.

## Применение миграций

PostgreSQL должен быть запущен, а `.env` заполнен.

```powershell
.\.venv\Scripts\python.exe -m alembic upgrade head
```

Проверка текущей версии:

```powershell
.\.venv\Scripts\python.exe -m alembic current
```

Метка `(head)` означает последнюю доступную версию миграций.

## Запуск FastAPI

```powershell
.\.venv\Scripts\python.exe -m uvicorn main:app --reload
```

Оставьте этот терминал работающим.

Адреса для проверки на компьютере:

- `http://127.0.0.1:8000/health` — работа Python-сервера.
- `http://127.0.0.1:8000/health/db` — доступность базы данных.
- `http://127.0.0.1:8000/docs` — интерактивная документация API.

При доступной базе `/health/db` возвращает:

```json
{
  "status": "ok",
  "database": "available"
}
```

При ошибке подключения к базе возвращается HTTP 503.

## Остановка

FastAPI: нажмите Ctrl + C в терминале сервера.

PostgreSQL:

```powershell
& "C:\Users\Admin\PostgreSQL18-extracted\pgsql\bin\pg_ctl.exe" -D "C:\Users\Admin\nutriscan-pgdata" -m fast stop
```

Данные после обычной остановки сохраняются.