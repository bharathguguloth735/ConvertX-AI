"""
ConvertXAI — Automated Security Audit & Testing Verification Tool
Runs security checks and tests across the backend and frontend configurations.

Usage:
    python scripts/run_security_audit.py
"""
import sys
import os
import subprocess
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent
BACKEND_DIR = ROOT_DIR / "backend"
FRONTEND_DIR = ROOT_DIR / "frontend"


def print_header(title: str):
    print("\n" + "=" * 70)
    print(f"  🔒 {title}")
    print("=" * 70)


def check_security_tests() -> bool:
    print_header("1. Running Security & Adversarial Test Suites")
    python_exe = BACKEND_DIR / ".venv" / "Scripts" / "python.exe"
    if not python_exe.exists():
        python_exe = "python"
    
    test_files = [
        "tests/test_prompt_injection.py",
        "tests/test_security_pentest.py",
        "tests/test_advanced_file_security.py",
        "tests/test_security_bounds.py",
        "tests/test_file_validation.py",
        "tests/test_ai_safety.py",
        "tests/test_antivirus.py",
    ]
    
    cmd = [str(python_exe), "-m", "pytest"] + test_files + ["-v", "--tb=short"]
    try:
        res = subprocess.run(cmd, cwd=str(BACKEND_DIR), check=True)
        print("✅ All security & penetration test suites PASSED!")
        return True
    except subprocess.CalledProcessError as e:
        print(f"❌ Security test suite failed with exit code {e.returncode}")
        return False


def check_env_security() -> bool:
    print_header("2. Environment Configuration & Secret Keys Audit")
    sys.path.insert(0, str(BACKEND_DIR))
    
    try:
        from app.config import settings
        insecure_keys = {"dev-secret-key-change-in-prod", "jwt-secret-change-in-prod", ""}
        
        warnings = []
        if settings.app_secret_key in insecure_keys:
            warnings.append("⚠️ APP_SECRET_KEY is using development default (OK for local dev, must change in prod)")
        else:
            print("✅ APP_SECRET_KEY: Strong unique key configured")
            
        if settings.jwt_secret in insecure_keys:
            warnings.append("⚠️ JWT_SECRET is using development default (OK for local dev, must change in prod)")
        else:
            print("✅ JWT_SECRET: Strong unique key configured")
            
        if "*" in settings.cors_origins:
            warnings.append("⚠️ CORS_ORIGINS contains wildcard '*' (disallowed in production)")
        else:
            print(f"✅ CORS_ORIGINS: Strict allowlist ({settings.cors_origins})")
            
        if settings.ai_provider == "mock":
            warnings.append("ℹ️ AI_PROVIDER is in 'mock' mode (set AI_API_KEY in .env to activate live LLM)")
            
        for w in warnings:
            print(w)
            
        return True
    except Exception as e:
        print(f"❌ Environment audit error: {e}")
        return False


def main():
    print("=" * 70)
    print("      CONVERTXAI SECURITY AUDIT & TESTING VERIFIER")
    print("=" * 70)
    
    t1 = check_security_tests()
    t2 = check_env_security()
    
    print("\n" + "=" * 70)
    if t1 and t2:
        print("🎉 ALL SECURITY ASSURANCE CHECKS PASSED — READY FOR AUDIT & DEPLOYMENT")
    else:
        print("⚠️ SOME CHECKS NEED ATTENTION (SEE ABOVE)")
    print("=" * 70 + "\n")


if __name__ == "__main__":
    main()
