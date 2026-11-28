#!/usr/bin/env python3
"""
SMOKE-HEALTH-01 — Conectividade básica de todos os microsserviços MIST.

Verifica se cada serviço responde ao endpoint /health com status 200.
Executado como parte da suíte de smoke tests para validar a saúde
do ecossistema antes de um deploy.

Uso:
    python scripts/smoke_health_check.py          # testa todos os serviços
    python scripts/smoke_health_check.py --ports  # lista portas conhecidas
    python scripts/smoke_health_check.py --host HOST  # host alternativo (default: localhost)
"""

import argparse
import json
import sys
import time
from dataclasses import dataclass, asdict
from datetime import datetime, timezone
from typing import Optional
from urllib.request import urlopen, Request
from urllib.error import URLError, HTTPError


@dataclass
class ServiceHealth:
    service: str
    url: str
    port: int
    status: str = "planned"  # planned, pass, fail
    response_time_ms: Optional[float] = None
    error: Optional[str] = None


# Serviços padrão do ecossistema MIST (docker-compose.yml)
DEFAULT_SERVICES = [
    ServiceHealth("gateway", "http://localhost:8000/health", 8000),
    ServiceHealth("auth-service", "http://localhost:8001/health", 8001),
    ServiceHealth("store-service", "http://localhost:8002/health", 8002),
    ServiceHealth("library-service", "http://localhost:8003/health", 8003),
    ServiceHealth("social-service", "http://localhost:8004/health", 8004),
    ServiceHealth("market-service", "http://localhost:8005/health", 8005),
    ServiceHealth("ugc-service", "http://localhost:8006/health", 8006),
    ServiceHealth("frontend", "http://localhost:3000/", 3000),
]


def check_health(service: ServiceHealth, timeout: float = 5.0) -> ServiceHealth:
    """Verifica a saúde de um serviço individual."""
    start = time.monotonic()
    try:
        req = Request(service.url, method="GET")
        req.add_header("User-Agent", "MIST-SmokeTest/1.0")
        with urlopen(req, timeout=timeout) as resp:
            elapsed_ms = (time.monotonic() - start) * 1000
            service.status = "pass"
            service.response_time_ms = round(elapsed_ms, 2)
            service.error = None
    except HTTPError as e:
        elapsed_ms = (time.monotonic() - start) * 1000
        # 503 pode ser considerado pass se o serviço está subindo
        if e.code == 503:
            service.status = "fail"
            service.error = f"HTTP 503 — serviço ainda não pronto"
        else:
            service.status = "fail"
            service.error = f"HTTP {e.code} — {e.reason}"
        service.response_time_ms = round(elapsed_ms, 2)
    except URLError as e:
        elapsed_ms = (time.monotonic() - start) * 1000
        service.status = "fail"
        service.error = str(e.reason)
        service.response_time_ms = round(elapsed_ms, 2)
    except TimeoutError:
        elapsed_ms = (time.monotonic() - start) * 1000
        service.status = "fail"
        service.error = "timeout"
        service.response_time_ms = round(elapsed_ms, 2)

    return service


def check_all_services(
    services: list[ServiceHealth],
    host: str = "localhost",
    timeout: float = 5.0,
) -> list[ServiceHealth]:
    """Verifica a saúde de todos os serviços."""
    results = []
    for svc in services:
        # Substitui host se fornecido
        if host != "localhost" and svc.port:
            url_parts = svc.url.split(":")
            if len(url_parts) >= 3:
                svc.url = f"http://{host}:{svc.port}{svc.url.split('/')[-1] if '/' in svc.url else '/'}"
        results.append(check_health(svc, timeout))
    return results


def print_summary(results: list[ServiceHealth]) -> bool:
    """Imprime um resumo e retorna True se todos passaram."""
    total = len(results)
    passed = sum(1 for r in results if r.status == "pass")
    failed = sum(1 for r in results if r.status == "fail")
    planned = sum(1 for r in results if r.status == "planned")

    print("\n" + "=" * 60)
    print("SMOKE-HEALTH-01 — Health Check Summary")
    print("=" * 60)
    print(f"  Total: {total} | Pass: {passed} | Fail: {failed} | Planned: {planned}")
    print("-" * 60)

    all_pass = True
    for r in results:
        icon = "✅" if r.status == "pass" else "❌" if r.status == "fail" else "⏳"
        line = f"  {icon} {r.service:<20} {r.status:>6}  "
        if r.response_time_ms is not None:
            line += f"({r.response_time_ms:.1f}ms)"
        if r.error:
            line += f" — {r.error}"
        print(line)
        if r.status != "pass":
            all_pass = False

    print("=" * 60)
    if all_pass:
        print("  🎉 All services healthy — Deploy Ready!")
    else:
        print("  ⚠️  One or more services unhealthy — NOT Deploy Ready")
    print("=" * 60 + "\n")

    return all_pass


def main():
    parser = argparse.ArgumentParser(description="SMOKE-HEALTH-01: Health check for MIST microservices")
    parser.add_argument("--host", default="localhost", help="Host to check (default: localhost)")
    parser.add_argument("--timeout", type=float, default=5.0, help="Timeout per service in seconds (default: 5.0)")
    parser.add_argument("--ports", action="store_true", help="List known ports and exit")
    parser.add_argument("--json", action="store_true", help="Output results as JSON")
    args = parser.parse_args()

    if args.ports:
        print("Known MIST service ports:")
        for svc in DEFAULT_SERVICES:
            print(f"  {svc.port}: {svc.service} ({svc.url})")
        return 0

    results = check_all_services(DEFAULT_SERVICES, host=args.host, timeout=args.timeout)

    if args.json:
        output = {
            "test": "SMOKE-HEALTH-01",
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "host": args.host,
            "results": [asdict(r) for r in results],
            "all_pass": all(r.status == "pass" for r in results),
        }
        print(json.dumps(output, indent=2))
    else:
        all_pass = print_summary(results)
        if not all_pass:
            return 1

    return 0


if __name__ == "__main__":
    sys.exit(main())
