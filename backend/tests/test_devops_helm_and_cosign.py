"""
Tests for DevOps, CI/CD, Helm Charts, SealedSecrets, ExternalSecrets, and Cosign Signing.
"""

import sys
from pathlib import Path

import yaml

REPO_ROOT = Path(__file__).resolve().parent.parent.parent
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

HELM_DIR = REPO_ROOT / "deploy" / "helm" / "convertxai"
WORKFLOWS_DIR = REPO_ROOT / ".github" / "workflows"
K8S_DIR = REPO_ROOT / "infrastructure" / "kubernetes"


class TestHelmChartAndSecrets:
    """Verifies Helm Chart structure and multi-mode secret management."""

    def test_chart_yaml_metadata(self):
        chart_file = HELM_DIR / "Chart.yaml"
        assert chart_file.exists(), "Chart.yaml must exist"
        with open(chart_file, encoding="utf-8") as f:
            chart = yaml.safe_load(f)
        assert chart["apiVersion"] == "v2"
        assert chart["name"].lower() == "convertxai"
        assert "version" in chart
        assert "appVersion" in chart

    def test_values_yaml_contains_secrets_modes(self):
        values_file = HELM_DIR / "values.yaml"
        assert values_file.exists(), "values.yaml must exist"
        with open(values_file, encoding="utf-8") as f:
            values = yaml.safe_load(f)

        assert "secrets" in values, "values.yaml must define secrets block"
        sec = values["secrets"]
        assert "sealedSecrets" in sec, "sealedSecrets mode must be configured"
        assert "externalSecrets" in sec, "externalSecrets mode must be configured"
        assert "standardSecret" in sec, "standardSecret mode must be configured"

    def test_values_staging_yaml_valid(self):
        staging_file = HELM_DIR / "values-staging.yaml"
        assert staging_file.exists(), "values-staging.yaml must exist"
        with open(staging_file, encoding="utf-8") as f:
            staging = yaml.safe_load(f)
        assert staging.get("global", {}).get("environment") == "staging"
        assert "secrets" in staging

    def test_helm_template_secrets_supports_all_modes(self):
        secrets_template = HELM_DIR / "templates" / "secrets.yaml"
        assert secrets_template.exists(), "templates/secrets.yaml must exist"
        content = secrets_template.read_text(encoding="utf-8")

        # Must support Bitnami SealedSecrets
        assert "bitnami.com/v1alpha1" in content
        assert "kind: SealedSecret" in content

        # Must support ExternalSecrets Operator
        assert "external-secrets.io/v1beta1" in content
        assert "kind: ExternalSecret" in content

        # Must support Standard Secret
        assert "kind: Secret" in content

    def test_deployment_templates_mount_secret_ref(self):
        api_deploy = (HELM_DIR / "templates" / "deployment-api.yaml").read_text(encoding="utf-8")
        worker_deploy = (HELM_DIR / "templates" / "deployment-worker.yaml").read_text(encoding="utf-8")

        assert "envFrom:" in api_deploy
        assert "secretRef:" in api_deploy
        assert "envFrom:" in worker_deploy
        assert "secretRef:" in worker_deploy

    def test_zero_inline_credentials_in_helm_values(self):
        import importlib.util

        script_path = REPO_ROOT / "scripts" / "verify_production_readiness.py"
        spec = importlib.util.spec_from_file_location("verify_production_readiness", str(script_path))
        mod = importlib.util.module_from_spec(spec)
        assert spec.loader is not None
        spec.loader.exec_module(mod)

        assert mod.audit_helm_for_inline_credentials() is True, "Helm values must contain zero inline passwords"

    def test_prometheus_slos_template_and_alerts(self):
        slo_file = HELM_DIR / "templates" / "prometheus-slos.yaml"
        assert slo_file.exists(), "templates/prometheus-slos.yaml must exist"
        content = slo_file.read_text(encoding="utf-8")
        assert "kind: PrometheusRule" in content
        assert "convertxai:http_requests:success_ratio_5m" in content
        assert "ConvertXAIAvailabilitySLOBreach" in content
        assert "ConvertXAILatencySLOBreach" in content
        assert "ConvertXAIConversionTaskFailureRateHigh" in content

    def test_slos_and_error_budgets_documentation_exists(self):
        slo_doc = REPO_ROOT / "docs" / "slos-and-error-budgets.md"
        assert slo_doc.exists(), "docs/slos-and-error-budgets.md must exist"
        content = slo_doc.read_text(encoding="utf-8")
        assert "99.9%" in content
        assert "Error Budget" in content


class TestCosignAndCDPipeline:
    """Verifies Cosign container signing and Staging CD workflow."""

    def test_staging_cd_workflow_exists_and_requests_oidc_token(self):
        cd_file = WORKFLOWS_DIR / "cd-staging.yml"
        assert cd_file.exists(), ".github/workflows/cd-staging.yml must exist"
        content = cd_file.read_text(encoding="utf-8")

        # Crucial for Sigstore keyless signing
        assert "id-token: write" in content
        assert "cosign-installer" in content
        assert "smoke_test.py" in content
        assert "branches: [develop]" in content or "develop" in content

    def test_ci_workflow_has_cosign_installer(self):
        ci_file = WORKFLOWS_DIR / "ci.yml"
        assert ci_file.exists(), ".github/workflows/ci.yml must exist"
        content = ci_file.read_text(encoding="utf-8")
        assert "cosign-installer" in content


class TestKubernetesStandaloneManifests:
    """Verifies standalone SealedSecret and ExternalSecret manifests."""

    def test_standalone_sealed_secret_manifest(self):
        manifest = K8S_DIR / "sealed-secrets.yaml"
        assert manifest.exists()
        with open(manifest, encoding="utf-8") as f:
            doc = yaml.safe_load(f)
        assert doc["apiVersion"] == "bitnami.com/v1alpha1"
        assert doc["kind"] == "SealedSecret"
        assert "encryptedData" in doc["spec"]

    def test_standalone_external_secret_manifest(self):
        manifest = K8S_DIR / "external-secrets.yaml"
        assert manifest.exists()
        content = manifest.read_text(encoding="utf-8")
        docs = list(yaml.safe_load_all(content))
        kinds = {d["kind"] for d in docs if d}
        assert "SecretStore" in kinds
        assert "ExternalSecret" in kinds
