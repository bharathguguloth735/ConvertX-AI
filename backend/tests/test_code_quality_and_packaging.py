"""
Tests for Code Quality, PEP 561 Type Marker Export, and Conventional Commits Configuration.
"""

import json
import re
from pathlib import Path

import pytest

REPO_ROOT = Path(__file__).resolve().parent.parent.parent
BACKEND_DIR = Path(__file__).resolve().parent.parent


class TestPEP561TypeMarker:
    """Verifies PEP 561 inline typing marker and package export configuration."""

    def test_py_typed_file_exists_in_app_package(self):
        py_typed_path = BACKEND_DIR / "app" / "py.typed"
        assert py_typed_path.exists(), "app/py.typed marker file must exist for PEP 561 compliance"
        assert py_typed_path.is_file(), "app/py.typed must be a file"

    def test_pyproject_toml_declares_package_data_and_py_typed(self):
        pyproject_path = BACKEND_DIR / "pyproject.toml"
        assert pyproject_path.exists(), "pyproject.toml must exist"
        content = pyproject_path.read_text(encoding="utf-8")

        # Verify build-system is declared
        assert "[build-system]" in content
        assert "setuptools" in content

        # Verify package-data includes py.typed
        assert "[tool.setuptools.package-data]" in content
        assert "py.typed" in content

    def test_importlib_locates_app_and_py_typed(self):
        import importlib.util

        spec = importlib.util.find_spec("app")
        assert spec is not None, "app module must be discoverable"
        assert spec.submodule_search_locations is not None

        app_dir = Path(spec.submodule_search_locations[0])
        py_typed = app_dir / "py.typed"
        assert py_typed.exists(), "py.typed must be discoverable in the importable app directory"

    def test_pyright_configuration_includes_app_package(self):
        pyproject_path = BACKEND_DIR / "pyproject.toml"
        content = pyproject_path.read_text(encoding="utf-8")
        assert "[tool.pyright]" in content
        assert '"app"' in content


class TestCommitlintConfiguration:
    """Verifies Conventional Commits commitlint rules and repository git hooks."""

    def test_commitlint_config_file_exists_and_is_valid_json(self):
        config_path = REPO_ROOT / ".commitlintrc.json"
        assert config_path.exists(), ".commitlintrc.json must exist in repository root"

        with open(config_path, encoding="utf-8") as f:
            config = json.load(f)

        assert "@commitlint/config-conventional" in config.get("extends", [])
        rules = config.get("rules", {})
        type_enum_rule = rules.get("type-enum")
        assert type_enum_rule is not None, "type-enum rule must be explicitly configured"

        expected_types = {"feat", "fix", "docs", "style", "refactor", "perf", "test", "build", "ci", "chore", "revert"}
        configured_types = set(type_enum_rule[2])
        assert expected_types.issubset(configured_types), f"Missing standard types: {expected_types - configured_types}"

    def test_conventional_commit_regex_validation(self):
        config_path = REPO_ROOT / ".commitlintrc.json"
        with open(config_path, encoding="utf-8") as f:
            config = json.load(f)
        types = config["rules"]["type-enum"][2]

        # Pattern according to Conventional Commits specification
        pattern = rf"^({'|'.join(types)})(\([a-zA-Z0-9_\-\.\/]+\))?(!)?:\s+[^\n]+"
        regex = re.compile(pattern)

        # Valid commit examples
        valid_commits = [
            "feat: add web real-time progress layer",
            "fix(security): resolve csp violation header reporting",
            "chore(deps): bump vite to 5.4.0",
            "docs(contributing): document py.typed marker and commitlint",
            "refactor(workers): extract media environment initialization",
            "test(api): add comprehensive e2e contract validation",
            "ci(github): add automated sbom and commitlint gates",
            "feat(api)!: breaking change to conversion response payload",
        ]

        for msg in valid_commits:
            assert regex.match(msg) is not None, f"Expected valid commit message to match: {msg}"

        # Invalid commit examples
        invalid_commits = [
            "random commit message without type",
            "Fixed a bug in pdf",
            "feat no colon in commit message",
            "unknown_type(scope): invalid type",
            "feat:",
        ]

        for msg in invalid_commits:
            assert regex.match(msg) is None, f"Expected invalid commit message to fail match: {msg}"

    def test_husky_commit_msg_hook_configured(self):
        hook_path = REPO_ROOT / ".husky" / "commit-msg"
        assert hook_path.exists(), ".husky/commit-msg git hook must exist"
        content = hook_path.read_text(encoding="utf-8")
        assert "commitlint" in content

    def test_github_actions_ci_has_commitlint_gate(self):
        ci_path = REPO_ROOT / ".github" / "workflows" / "ci.yml"
        assert ci_path.exists(), ".github/workflows/ci.yml must exist"
        content = ci_path.read_text(encoding="utf-8")
        assert "commitlint" in content
        assert "@commitlint/config-conventional" in content


class TestBackendCodeQualityImprovements:
    """Verifies Celery consolidation, single OCR mount, service DI, Ruff config, __all__, and bcrypt rounds."""

    def test_single_canonical_celery_app(self):
        assert not (BACKEND_DIR / "app" / "worker").exists(), "Duplicate app/worker package must stay removed"
        assert (BACKEND_DIR / "app" / "workers" / "celery_app.py").exists()

    def test_ruff_configured_in_pyproject(self):
        backend_toml = (BACKEND_DIR / "pyproject.toml").read_text(encoding="utf-8")
        root_toml = (REPO_ROOT / "pyproject.toml").read_text(encoding="utf-8")
        assert "[tool.ruff]" in backend_toml
        assert "[tool.ruff.lint]" in backend_toml
        assert "[tool.ruff]" in root_toml

    def test_all_init_files_declare_dunder_all(self):
        init_files = list((BACKEND_DIR / "app").rglob("__init__.py"))
        assert init_files
        missing = [
            str(p.relative_to(BACKEND_DIR)) for p in init_files if "__all__" not in p.read_text(encoding="utf-8")
        ]
        assert missing == [], f"Missing __all__ in: {missing}"

    def test_bcrypt_explicit_work_factor_12(self):
        from app.security.auth import hash_password, verify_password

        hashed = hash_password("ConvertX-Secret-Test-2026!")
        assert hashed.startswith(("$2b$12$", "$2a$12$"))
        assert verify_password("ConvertX-Secret-Test-2026!", hashed)

    def test_ocr_router_mounted_without_duplicates(self):
        from app.main import app

        paths = []
        for route in app.routes:
            contexts = route.effective_route_contexts() if hasattr(route, "effective_route_contexts") else [route]
            for ctx in contexts:
                if getattr(ctx, "path", "") and getattr(ctx, "methods", None):
                    paths.append(ctx.path)

        assert "/api/ocr/extract" in paths
        assert "/api/api/ocr/extract" not in paths
        assert "/ocr/extract" not in paths
        assert paths.count("/api/ocr/extract") == 1

    @pytest.mark.asyncio
    async def test_service_dependency_injection_overrides(self):
        from app.main import app
        from app.services.dependencies import get_ai_provider, get_pdf_service, get_stt_service
        from httpx import ASGITransport, AsyncClient

        pdf_svc = await get_pdf_service()
        assert hasattr(pdf_svc, "pdf_to_text")

        class _FakeSTT:
            provider = "fake-di-whisper"

        class _FakeAI:
            async def translate(self, text: str, target_language: str, source_language: str = "auto") -> str:
                return f"[{target_language}] {text}"

        app.dependency_overrides[get_stt_service] = lambda: _FakeSTT()
        app.dependency_overrides[get_ai_provider] = lambda: _FakeAI()
        try:
            async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
                stt_resp = await client.get("/api/ai/transcribe/supported-formats")
                assert stt_resp.status_code == 200
                assert stt_resp.json()["provider"] == "fake-di-whisper"
        finally:
            app.dependency_overrides.pop(get_stt_service, None)
            app.dependency_overrides.pop(get_ai_provider, None)
