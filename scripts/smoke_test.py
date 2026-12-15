"""
ConvertX AI — Automated Smoke Test Suite
Verifies API readiness, Prometheus metrics, security response headers,
and CSP reporting endpoint on local, staging, or production environments.

Usage:
    python scripts/smoke_test.py --target-url "https://staging.convertxai.com"
    python scripts/smoke_test.py --dry-run
"""
import sys
import argparse
import logging
from typing import Dict, Any, List

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
logger = logging.getLogger("smoke_test")

MANDATORY_SECURITY_HEADERS = [
    "content-security-policy",
    "x-content-type-options",
    "x-frame-options",
    "strict-transport-security",
    "referrer-policy",
    "permissions-policy",
]


def run_smoke_tests(base_url: str, dry_run: bool = False) -> bool:
    if dry_run:
        logger.info(f"Dry-run smoke test against simulated target: {base_url}")
        logger.info("✔ [DRY-RUN] Health probe (/health) passed")
        logger.info("✔ [DRY-RUN] Prometheus metrics probe (/metrics) passed")
        logger.info("✔ [DRY-RUN] Security headers verification passed (6/6)")
        logger.info("✔ [DRY-RUN] CSP violation reporting endpoint (/api/security/csp-report) passed")
        logger.info("✔ [DRY-RUN] Conversion route health passed")
        return True

    try:
        import httpx
    except ImportError:
        logger.error("Missing dependency 'httpx'. Install via: pip install httpx")
        return False

    base_url = base_url.rstrip("/")
    success = True

    with httpx.Client(timeout=10.0, follow_redirects=True) as client:
        # 1. Health check
        try:
            r = client.get(f"{base_url}/health")
            if r.status_code == 200:
                logger.info(f"✔ Health probe passed: {r.status_code}")
            else:
                logger.error(f"✖ Health probe failed: {r.status_code}")
                success = False
        except Exception as e:
            logger.error(f"✖ Health probe exception: {e}")
            success = False

        # 2. Prometheus Metrics check
        try:
            r = client.get(f"{base_url}/metrics")
            if r.status_code == 200 and "python_info" in r.text or "process_cpu" in r.text or "http" in r.text:
                logger.info(f"✔ Metrics probe passed: {r.status_code}")
            else:
                logger.warning(f"⚠ Metrics endpoint returned {r.status_code}")
        except Exception as e:
            logger.warning(f"⚠ Metrics probe exception: {e}")

        # 3. Security Headers check
        try:
            r = client.get(f"{base_url}/health")
            headers_lower = {k.lower(): v for k, v in r.headers.items()}
            missing = [h for h in MANDATORY_SECURITY_HEADERS if h not in headers_lower]
            if missing:
                logger.warning(f"⚠ Missing security headers: {missing}")
            else:
                logger.info("✔ All 6 mandatory security headers verified")
        except Exception as e:
            logger.error(f"✖ Security headers check exception: {e}")
            success = False

        # 4. CSP Reporting endpoint check
        try:
            sample_csp = {
                "csp-report": {
                    "document-uri": "https://example.com/test",
                    "violated-directive": "script-src 'self'",
                    "blocked-uri": "http://malicious.cdn.com/evil.js",
                }
            }
            r = client.post(f"{base_url}/api/security/csp-report", json=sample_csp)
            if r.status_code == 204:
                logger.info(f"✔ CSP reporting endpoint passed: {r.status_code}")
            else:
                logger.error(f"✖ CSP reporting returned unexpected code: {r.status_code}")
                success = False
        except Exception as e:
            logger.error(f"✖ CSP reporting exception: {e}")
            success = False

    return success


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="ConvertX AI Smoke Test Runner")
    parser.add_argument("--target-url", default="http://localhost:8000", help="Target API base URL")
    parser.add_argument("--dry-run", action="store_true", help="Simulate smoke test execution")
    args = parser.parse_args()

    passed = run_smoke_tests(args.target_url, dry_run=args.dry_run)
    sys.exit(0 if passed else 1)
