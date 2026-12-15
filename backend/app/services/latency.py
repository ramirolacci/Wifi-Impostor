import asyncio
import re
import subprocess
from datetime import datetime, timezone
from typing import Optional

from app.config import EXTERNAL_PING_TARGETS, PING_TIMEOUT_MS
from app.models import LatencyResponse, LatencyTargetStats
from app.services.wifi_info import get_wifi_overview

CREATE_NO_WINDOW = getattr(subprocess, "CREATE_NO_WINDOW", 0)

_TIME_RE = re.compile(r"(?:time|tiempo)\s*([<=])\s*(\d+(?:[.,]\d+)?)\s*ms", re.IGNORECASE)


def parse_ping_samples(output: str, expected_count: int = 4) -> list[Optional[float]]:
    """Extract per-packet RTTs in ms from Windows ping output."""
    samples: list[Optional[float]] = []
    for line in output.splitlines():
        match = _TIME_RE.search(line)
        if match:
            op, num = match.groups()
            val = float(num.replace(",", "."))
            samples.append(0.5 if op == "<" and val <= 1.0 else val)
        elif any(
            err in line.lower()
            for err in ("timed out", "tiempo de espera agotado", "unreachable", "inaccesible")
        ):
            samples.append(None)

    while len(samples) < expected_count:
        samples.append(None)
    return samples[:expected_count]


def compute_latency_stats(
    target: str, label: str, samples: list[Optional[float]]
) -> LatencyTargetStats:
    valid = [s for s in samples if s is not None]
    total = len(samples) if samples else 1
    loss = round(((total - len(valid)) / total) * 100.0, 1)

    if not valid:
        return LatencyTargetStats(
            target=target,
            label=label,
            reachable=False,
            packet_loss_percent=100.0,
            samples_ms=samples,
        )

    avg_ms = round(sum(valid) / len(valid), 2)
    min_ms = round(min(valid), 2)
    max_ms = round(max(valid), 2)

    if len(valid) >= 2:
        diffs = [abs(valid[i] - valid[i - 1]) for i in range(1, len(valid))]
        jitter_ms = round(sum(diffs) / len(diffs), 2)
    else:
        jitter_ms = 0.0

    return LatencyTargetStats(
        target=target,
        label=label,
        reachable=True,
        avg_ms=avg_ms,
        min_ms=min_ms,
        max_ms=max_ms,
        jitter_ms=jitter_ms,
        packet_loss_percent=loss,
        samples_ms=samples,
    )


def _ping_sync(target: str, count: int = 4, timeout_ms: int = PING_TIMEOUT_MS) -> str:
    result = subprocess.run(
        ["ping", "-n", str(count), "-w", str(timeout_ms), target],
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        timeout=max(5, count * 2),
        creationflags=CREATE_NO_WINDOW,
    )
    return result.stdout


async def measure_target(target: str, label: str, count: int = 4) -> LatencyTargetStats:
    out = await asyncio.to_thread(_ping_sync, target, count)
    samples = parse_ping_samples(out, expected_count=count)
    return compute_latency_stats(target, label, samples)


async def measure_network_latency(gateway_ip: Optional[str] = None) -> LatencyResponse:
    if gateway_ip is None:
        overview = await get_wifi_overview(include_public_ip=False)
        gateway_ip = overview.gateway_ip

    tasks = []
    if gateway_ip:
        tasks.append(measure_target(gateway_ip, "Router (Gateway)"))
    tasks.append(measure_target(EXTERNAL_PING_TARGETS[0], f"Internet ({EXTERNAL_PING_TARGETS[0]})"))

    results = await asyncio.gather(*tasks)
    gateway_stats = results[0] if gateway_ip else None
    internet_stats = results[1] if gateway_ip else results[0]

    return LatencyResponse(
        timestamp=datetime.now(timezone.utc).isoformat(),
        gateway=gateway_stats,
        internet=internet_stats,
    )
