import math
from collections import deque
from threading import Lock
from time import monotonic

from fastapi import HTTPException, Request


def create_rate_limit(
    max_requests: int,
    window_seconds: int,
):
    history: dict[str, deque[float]] = {}
    lock = Lock()
    max_addresses = 10000

    def check_limit(request: Request) -> None:
        address = (
            request.client.host
            if request.client is not None
            else "unknown"
        )

        with lock:
            now = monotonic()
            cutoff = now - window_seconds

            # Удаляем старые записи, чтобы не накапливать их.
            stale_addresses = [
                key
                for key, times in history.items()
                if not times or times[-1] <= cutoff
            ]

            for key in stale_addresses:
                del history[key]

            if address not in history:
                if len(history) >= max_addresses:
                    raise HTTPException(
                        status_code=429,
                        detail="Слишком много запросов. Попробуйте позже.",
                        headers={
                            "Retry-After": str(window_seconds)
                        },
                    )

                history[address] = deque()

            times = history[address]

            while times and times[0] <= cutoff:
                times.popleft()

            if len(times) >= max_requests:
                retry_after = max(
                    1,
                    math.ceil(
                        times[0] + window_seconds - now
                    ),
                )

                raise HTTPException(
                    status_code=429,
                    detail="Слишком много запросов. Попробуйте позже.",
                    headers={
                        "Retry-After": str(retry_after)
                    },
                )

            times.append(now)

    return check_limit


limit_auth = create_rate_limit(
    max_requests=10,
    window_seconds=60,
)

limit_recovery = create_rate_limit(
    max_requests=3,
    window_seconds=60,
)

limit_reset = create_rate_limit(
    max_requests=5,
    window_seconds=60,
)