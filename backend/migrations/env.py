from logging.config import fileConfig

from alembic import context

from database import database_url, engine


config = context.config

# Подключаем настройки вывода сообщений из alembic.ini.
if config.config_file_name is not None:
    fileConfig(config.config_file_name)

# Модели таблиц приложения пока не подключены.
target_metadata = None


def run_migrations_offline():
    """Подготовить SQL-команды без подключения к базе."""
    context.configure(
        url=database_url,
        target_metadata=target_metadata,
        literal_binds=True,
        dialect_opts={"paramstyle": "named"},
    )

    with context.begin_transaction():
        context.run_migrations()


def run_migrations_online():
    """Выполнить миграции через подключение к базе."""
    with engine.connect() as connection:
        context.configure(
            connection=connection,
            target_metadata=target_metadata,
        )

        with context.begin_transaction():
            context.run_migrations()


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()