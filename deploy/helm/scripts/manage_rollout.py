#!/usr/bin/env python3
"""
ConvertXAI — Kubernetes & Helm Rollout Management CLI
Automates Canary weight progressive stepping, promotion, and Blue/Green traffic cutovers.

Usage:
  python manage_rollout.py canary-status
  python manage_rollout.py canary-set-weight --weight 25
  python manage_rollout.py canary-promote
  python manage_rollout.py bluegreen-status
  python manage_rollout.py bluegreen-switch --color green
"""

import argparse
import json
import os
import sys
import yaml
from pathlib import Path

HELM_VALUES_PATH = Path(__file__).resolve().parent.parent / "convertxai" / "values.yaml"


def load_helm_values(values_path: Path = HELM_VALUES_PATH) -> dict:
    if not values_path.exists():
        raise FileNotFoundError(f"Helm values file not found at {values_path}")
    with open(values_path, "r", encoding="utf-8") as f:
        return yaml.safe_load(f) or {}


def save_helm_values(data: dict, values_path: Path = HELM_VALUES_PATH) -> None:
    with open(values_path, "w", encoding="utf-8") as f:
        yaml.safe_dump(data, f, sort_keys=False)


def canary_status(values_path: Path = HELM_VALUES_PATH) -> dict:
    values = load_helm_values(values_path)
    strategy = values.get("deploymentStrategy", {})
    canary = strategy.get("canary", {})
    status = {
        "strategy": strategy.get("type", "RollingUpdate"),
        "canary_enabled": canary.get("enabled", False),
        "traffic_weight_percent": canary.get("weight", 0),
        "canary_tag": canary.get("image", {}).get("tag", "unknown"),
        "header_routing": canary.get("header", None),
        "replicas": canary.get("replicaCount", 0),
    }
    print("🐥 Canary Deployment Status:")
    print(json.dumps(status, indent=2))
    return status


def canary_set_weight(weight: int, values_path: Path = HELM_VALUES_PATH) -> dict:
    if not 0 <= weight <= 100:
        raise ValueError("Canary weight must be between 0 and 100")
    values = load_helm_values(values_path)
    strategy = values.setdefault("deploymentStrategy", {})
    canary = strategy.setdefault("canary", {})
    canary["enabled"] = True
    canary["weight"] = weight
    strategy["type"] = "Canary"
    save_helm_values(values, values_path)
    print(f"✅ Canary traffic weight successfully shifted to {weight}%")
    return canary_status(values_path)


def canary_promote(values_path: Path = HELM_VALUES_PATH) -> dict:
    """Promotes canary build to primary production image tag and shifts 100% traffic."""
    values = load_helm_values(values_path)
    strategy = values.setdefault("deploymentStrategy", {})
    canary = strategy.setdefault("canary", {})
    canary_tag = canary.get("image", {}).get("tag", "latest")

    # Update primary API image tag
    values.setdefault("image", {}).setdefault("api", {})["tag"] = canary_tag

    # Reset canary
    canary["enabled"] = False
    canary["weight"] = 0
    strategy["type"] = "RollingUpdate"

    save_helm_values(values, values_path)
    print(f"🚀 Canary tag '{canary_tag}' successfully promoted to primary production deployment!")
    return canary_status(values_path)


def bluegreen_status(values_path: Path = HELM_VALUES_PATH) -> dict:
    values = load_helm_values(values_path)
    strategy = values.get("deploymentStrategy", {})
    bg = strategy.get("blueGreen", {})
    status = {
        "strategy": strategy.get("type", "RollingUpdate"),
        "bluegreen_enabled": bg.get("enabled", False),
        "active_color": bg.get("activeColor", "blue"),
        "blue_tag": bg.get("blue", {}).get("imageTag", "unknown"),
        "green_tag": bg.get("green", {}).get("imageTag", "unknown"),
    }
    print("🔵🟢 Blue-Green Deployment Status:")
    print(json.dumps(status, indent=2))
    return status


def bluegreen_switch(color: str, values_path: Path = HELM_VALUES_PATH) -> dict:
    color = color.lower()
    if color not in ("blue", "green"):
        raise ValueError("Color must be either 'blue' or 'green'")
    values = load_helm_values(values_path)
    strategy = values.setdefault("deploymentStrategy", {})
    strategy["type"] = "BlueGreen"
    bg = strategy.setdefault("blueGreen", {})
    bg["enabled"] = True
    bg["activeColor"] = color
    save_helm_values(values, values_path)
    print(f"🔀 Active service selector switched to '{color.upper()}' release")
    return bluegreen_status(values_path)


def main():
    parser = argparse.ArgumentParser(description="ConvertXAI Rollout Management CLI")
    subparsers = parser.add_subparsers(dest="command")

    subparsers.add_parser("canary-status", help="Display active canary weight and metrics")

    p_weight = subparsers.add_parser("canary-set-weight", help="Adjust canary traffic weight (0-100)")
    p_weight.add_argument("--weight", type=int, required=True, help="Percentage (0-100)")

    subparsers.add_parser("canary-promote", help="Promote canary image to primary production")

    subparsers.add_parser("bluegreen-status", help="Display active Blue/Green color and versions")

    p_switch = subparsers.add_parser("bluegreen-switch", help="Switch traffic between Blue and Green")
    p_switch.add_argument("--color", choices=["blue", "green"], required=True, help="Active release color")

    args = parser.parse_args()

    if args.command == "canary-status":
        canary_status()
    elif args.command == "canary-set-weight":
        canary_set_weight(args.weight)
    elif args.command == "canary-promote":
        canary_promote()
    elif args.command == "bluegreen-status":
        bluegreen_status()
    elif args.command == "bluegreen-switch":
        bluegreen_switch(args.color)
    else:
        parser.print_help()


if __name__ == "__main__":
    main()
