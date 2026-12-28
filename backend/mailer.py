import smtplib
from email.message import EmailMessage
from email.utils import formatdate, make_msgid

from settings import settings


def send_email(
    recipient: str,
    subject: str,
    body: str,
) -> None:
    message = EmailMessage()

    message["From"] = str(settings.mail_from)
    message["To"] = recipient
    message["Subject"] = subject
    message["Date"] = formatdate(localtime=False)
    message["Message-ID"] = make_msgid()

    message.set_content(body)

    # Подключение только к локальному Mailpit.
    with smtplib.SMTP(
        host=settings.mailpit_host,
        port=settings.mailpit_port,
        timeout=5,
    ) as smtp:
        smtp.send_message(message)