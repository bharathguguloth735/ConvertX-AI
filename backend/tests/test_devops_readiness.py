"""
Automated Test Suite for DevOps & Deployment Readiness
Validates:
1. Staging environment configurations (docker-compose.staging.yml, values-staging.yaml, .env.staging.example)
2. Kubernetes & Helm Blue-Green and Progressive Canary deployment strategies (templates, values, rollout manager)
3. Automated database backup, integrity verification, and restore engine (scripts/db_backup.py, CronJob)
4. Centralized log aggregation pipeline (Loki, Promtail, Grafana datasource provisioning, dashboard)
"""

import importlib.util
import json
import tempfile
from pathlib import Path

import yaml

ROOT_DIR = Path(__file__).resolve().parent.parent.parent


def load_module_from_path(module_name: str, file_path: Path):
    spec = importlib.util.spec_from_file_location(module_name, str(file_path))
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


class TestStagingEnvironment:
    """Verifies staging configuration files and environment definitions."""

    def test_docker_compose_staging_validity(self):
        compose_path = ROOT_DIR / "docker-compose.staging.yml"
        assert compose_path.exists(), "docker-compose.staging.yml must exist"

        with open(compose_path, encoding="utf-8") as f:
            compose_data = yaml.safe_load(f)

        services = compose_data.get("services", {})
        assert "db_staging" in services
        assert "redis_staging" in services
        assert "api_staging" in services
        assert "worker_staging" in services
        assert "frontend_staging" in services

        # Check staging ports and environment
        api_env = services["api_staging"].get("environment", [])
        assert any("APP_ENV=staging" in item for item in api_env)
        assert services["api_staging"]["ports"] == ["8001:8000"]
        assert services["frontend_staging"]["ports"] == ["5176:80"]

        # Check network isolation
        networks = compose_data.get("networks", {})
        assert "staging_network" in networks

    def test_env_staging_example_completeness(self):
        env_example = ROOT_DIR / ".env.staging.example"
        assert env_example.exists()
        content = env_example.read_text(encoding="utf-8")

        assert "APP_ENV=staging" in content
        assert "staging.convertxai.com" in content
        assert "POSTGRES_USER=convertxai_staging" in content
        assert "DATABASE_URL=" in content
        assert "CELERY_BROKER_URL=" in content

    def test_helm_values_staging_validity(self):
        values_path = ROOT_DIR / "deploy" / "helm" / "convertxai" / "values-staging.yaml"
        assert values_path.exists()

        with open(values_path, encoding="utf-8") as f:
            values = yaml.safe_load(f)

        assert values.get("global", {}).get("environment") == "staging"
        assert values.get("global", {}).get("domain") == "staging.convertxai.com"
        assert values.get("replicaCount", {}).get("api") == 2
        assert values.get("env", {}).get("APP_ENV") == "staging"


class TestHelmDeploymentStrategies:
    """Verifies Canary and Blue-Green Helm deployment architecture."""

    def test_helm_values_deployment_strategy_schema(self):
        values_path = ROOT_DIR / "deploy" / "helm" / "convertxai" / "values.yaml"
        with open(values_path, encoding="utf-8") as f:
            values = yaml.safe_load(f)

        strategy = values.get("deploymentStrategy", {})
        assert strategy.get("type") in ("Canary", "BlueGreen", "RollingUpdate")
        assert "canary" in strategy
        assert "blueGreen" in strategy
        assert strategy["canary"]["weight"] == 15
        assert strategy["blueGreen"]["activeColor"] in ("blue", "green")

    def test_canary_templates_exist(self):
        templates_dir = ROOT_DIR / "deploy" / "helm" / "convertxai" / "templates"
        canary_deploy = templates_dir / "canary-deployment.yaml"
        canary_ingress = templates_dir / "canary-ingress.yaml"

        assert canary_deploy.exists()
        assert canary_ingress.exists()

        deploy_content = canary_deploy.read_text(encoding="utf-8")
        ingress_content = canary_ingress.read_text(encoding="utf-8")

        assert "api-canary" in deploy_content
        assert "track: canary" in deploy_content
        assert "nginx.ingress.kubernetes.io/canary" in ingress_content
        assert "nginx.ingress.kubernetes.io/canary-weight" in ingress_content

    def test_bluegreen_templates_and_service_selector(self):
        templates_dir = ROOT_DIR / "deploy" / "helm" / "convertxai" / "templates"
        bg_deploy = templates_dir / "bluegreen-deployment.yaml"
        service_file = templates_dir / "service.yaml"

        assert bg_deploy.exists()
        bg_content = bg_deploy.read_text(encoding="utf-8")
        assert "api-blue" in bg_content
        assert "api-green" in bg_content
        assert "color: blue" in bg_content
        assert "color: green" in bg_content

        service_content = service_file.read_text(encoding="utf-8")
        assert "color:" in service_content

    def test_rollout_manager_cli_functions(self):
        manage_rollout = load_module_from_path(
            "manage_rollout", ROOT_DIR / "deploy" / "helm" / "scripts" / "manage_rollout.py"
        )

        with tempfile.TemporaryDirectory() as tmpdir:
            test_values_file = Path(tmpdir) / "values.yaml"
            initial_data = {
                "image": {"api": {"tag": "v1.0.0"}},
                "deploymentStrategy": {
                    "type": "Canary",
                    "canary": {"enabled": True, "weight": 10, "image": {"tag": "v1.1.0-canary"}, "replicaCount": 2},
                    "blueGreen": {
                        "enabled": False,
                        "activeColor": "blue",
                        "blue": {"imageTag": "v1.0.0"},
                        "green": {"imageTag": "v1.1.0"},
                    },
                },
            }
            manage_rollout.save_helm_values(initial_data, test_values_file)

            # Test canary-status
            status = manage_rollout.canary_status(test_values_file)
            assert status["traffic_weight_percent"] == 10
            assert status["canary_tag"] == "v1.1.0-canary"

            # Test canary-set-weight
            manage_rollout.canary_set_weight(50, test_values_file)
            updated_status = manage_rollout.canary_status(test_values_file)
            assert updated_status["traffic_weight_percent"] == 50

            # Test canary-promote
            manage_rollout.canary_promote(test_values_file)
            promoted_values = manage_rollout.load_helm_values(test_values_file)
            assert promoted_values["image"]["api"]["tag"] == "v1.1.0-canary"
            assert promoted_values["deploymentStrategy"]["canary"]["weight"] == 0
            assert promoted_values["deploymentStrategy"]["type"] == "RollingUpdate"

            # Test bluegreen-switch
            manage_rollout.bluegreen_switch("green", test_values_file)
            bg_values = manage_rollout.load_helm_values(test_values_file)
            assert bg_values["deploymentStrategy"]["blueGreen"]["activeColor"] == "green"
            assert bg_values["deploymentStrategy"]["type"] == "BlueGreen"


class TestDatabaseBackupAutomation:
    """Verifies automated database backup creation, verification, and GFS rotation."""

    def test_db_backup_script_functions(self):
        db_backup = load_module_from_path("db_backup", ROOT_DIR / "scripts" / "db_backup.py")

        with tempfile.TemporaryDirectory() as tmpdir:
            backup_dir = Path(tmpdir) / "backups"
            backup_dir.mkdir(parents=True, exist_ok=True)

            # 1. Test create_backup in dry-run mode
            manifest = db_backup.create_backup(backup_dir=backup_dir, dry_run=True, custom_name="test_backup.sql.gz")
            assert manifest["filename"] == "test_backup.sql.gz"
            assert manifest["sha256"] is not None
            assert manifest["verified"] is True

            backup_file = backup_dir / "test_backup.sql.gz"
            assert backup_file.exists()
            assert (backup_dir / "test_backup.sql.gz.manifest.json").exists()

            # 2. Test verify_backup_integrity
            assert db_backup.verify_backup_integrity(backup_file) is True

            # 3. Test integrity mismatch detection
            with open(backup_file, "ab") as f:
                f.write(b"\nTAMPERED_CONTENT")
            assert db_backup.verify_backup_integrity(backup_file) is False

            # 4. Test dry-run restore
            # Create fresh clean backup
            db_backup.create_backup(backup_dir=backup_dir, dry_run=True, custom_name="clean_backup.sql.gz")
            clean_backup = backup_dir / "clean_backup.sql.gz"
            restore_result = db_backup.restore_backup(clean_backup, dry_run=True)
            assert restore_result is True

    def test_db_backup_gfs_rotation(self):
        db_backup = load_module_from_path("db_backup", ROOT_DIR / "scripts" / "db_backup.py")

        with tempfile.TemporaryDirectory() as tmpdir:
            backup_dir = Path(tmpdir) / "rotation_test"
            backup_dir.mkdir(parents=True, exist_ok=True)

            # Create 10 dummy backup files
            for i in range(10):
                f = backup_dir / f"backup_{i:02d}.sql.gz"
                f.write_text(f"-- backup {i}")
                (backup_dir / f"backup_{i:02d}.sql.gz.manifest.json").write_text("{}")

            # Rotate with keep_daily=5
            deleted = db_backup.rotate_backups(backup_dir, keep_daily=5)
            assert len(deleted) == 5

            remaining = list(backup_dir.glob("*.sql.gz"))
            assert len(remaining) == 5

    def test_helm_cronjob_backup_template(self):
        cronjob_path = ROOT_DIR / "deploy" / "helm" / "convertxai" / "templates" / "cronjob-db-backup.yaml"
        assert cronjob_path.exists()
        content = cronjob_path.read_text(encoding="utf-8")

        assert "kind: CronJob" in content
        assert 'schedule: "0 2 * * *"' in content
        assert "pg_dump" in content
        assert "sha256sum" in content


class TestLogAggregationPipeline:
    """Verifies Grafana Loki and Promtail configuration and dashboard provisioning."""

    def test_loki_config_validity(self):
        loki_config = ROOT_DIR / "docker" / "monitoring" / "loki" / "loki-config.yml"
        assert loki_config.exists()

        with open(loki_config, encoding="utf-8") as f:
            config = yaml.safe_load(f)

        assert config.get("auth_enabled") is False
        assert config.get("server", {}).get("http_listen_port") == 3100
        assert config.get("limits_config", {}).get("retention_period") == "336h"
        assert config.get("compactor", {}).get("retention_enabled") is True

    def test_promtail_config_validity(self):
        promtail_config = ROOT_DIR / "docker" / "monitoring" / "promtail" / "promtail-config.yml"
        assert promtail_config.exists()

        with open(promtail_config, encoding="utf-8") as f:
            config = yaml.safe_load(f)

        assert config.get("server", {}).get("http_listen_port") == 9080
        clients = config.get("clients", [])
        assert len(clients) > 0
        assert "loki:3100" in clients[0]["url"]

        scrape_configs = config.get("scrape_configs", [])
        jobs = [sc["job_name"] for sc in scrape_configs]
        assert "docker_containers" in jobs
        assert "convertxai_app_logs" in jobs
        assert "nginx_logs" in jobs

    def test_grafana_loki_datasource_provisioning(self):
        ds_file = ROOT_DIR / "docker" / "monitoring" / "grafana" / "provisioning" / "datasources" / "datasources.yml"
        assert ds_file.exists()

        with open(ds_file, encoding="utf-8") as f:
            data = yaml.safe_load(f)

        datasources = data.get("datasources", [])
        names = [d["name"] for d in datasources]
        assert "Prometheus" in names
        assert "Loki" in names

        loki_ds = next(d for d in datasources if d["name"] == "Loki")
        assert loki_ds["type"] == "loki"
        assert loki_ds["url"] == "http://loki:3100"

    def test_grafana_logs_dashboard_schema(self):
        dashboard_file = ROOT_DIR / "docker" / "monitoring" / "grafana" / "dashboards" / "convertxai_logs.json"
        assert dashboard_file.exists()

        with open(dashboard_file, encoding="utf-8") as f:
            dash = json.load(f)

        assert dash.get("title") == "ConvertXAI — Centralized Log Aggregation (Loki)"
        panels = dash.get("panels", [])
        assert len(panels) >= 5

        titles = [p["title"] for p in panels]
        assert any("Log Volume" in t for t in titles)
        assert any("Error" in t for t in titles)
        assert any("Log Stream" in t for t in titles)

    def test_docker_compose_includes_loki_and_promtail(self):
        compose_file = ROOT_DIR / "docker-compose.yml"
        with open(compose_file, encoding="utf-8") as f:
            compose = yaml.safe_load(f)

        services = compose.get("services", {})
        assert "loki" in services
        assert "promtail" in services
        assert services["loki"]["ports"] == ["3100:3100"]

        volumes = compose.get("volumes", {})
        assert "loki_data" in volumes
