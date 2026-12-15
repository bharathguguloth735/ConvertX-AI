"""
ConvertXAI — Coverage SVG Badge Generator
Reads pytest-cov JSON (`coverage.json`) and generates a crisp shields-style SVG badge.
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path


def _badge_color(pct: float) -> str:
    if pct >= 90:
        return "#2ea043"  # brightgreen
    if pct >= 80:
        return "#3fb950"  # green
    if pct >= 65:
        return "#d29922"  # yellow
    return "#f85149"      # red


def render_coverage_svg(label: str, pct: float) -> str:
    pct_text = f"{pct:.1f}%"
    color = _badge_color(pct)
    label_width = max(72, len(label) * 7 + 16)
    val_width = max(54, len(pct_text) * 8 + 14)
    total_width = label_width + val_width
    label_x = label_width / 2
    val_x = label_width + (val_width / 2)

    return f"""<svg xmlns="http://www.w3.org/2000/svg" width="{total_width}" height="20" role="img" aria-label="{label}: {pct_text}">
  <linearGradient id="s" x2="0" y2="100%">
    <stop offset="0" stop-color="#bbb" stop-opacity=".1"/>
    <stop offset="1" stop-opacity=".1"/>
  </linearGradient>
  <clipPath id="r"><rect width="{total_width}" height="20" rx="3" fill="#fff"/></clipPath>
  <g clip-path="url(#r)">
    <rect width="{label_width}" height="20" fill="#555"/>
    <rect x="{label_width}" width="{val_width}" height="20" fill="{color}"/>
    <rect width="{total_width}" height="20" fill="url(#s)"/>
  </g>
  <g fill="#fff" text-anchor="middle" font-family="Verdana,Geneva,DejaVu Sans,sans-serif" text-rendering="geometricPrecision" font-size="11">
    <text x="{label_x}" y="14">{label}</text>
    <text x="{val_x}" y="14" font-weight="bold">{pct_text}</text>
  </g>
</svg>
"""


def main() -> int:
    parser = argparse.ArgumentParser(description="Generate SVG badge from pytest-cov coverage.json")
    parser.add_argument("--input", default="backend/coverage.json", help="Path to coverage.json")
    parser.add_argument("--output", default="backend-coverage.svg", help="Output SVG path")
    parser.add_argument("--label", default="backend coverage", help="Badge left label")
    args = parser.parse_args()

    cov_path = Path(args.input)
    data = json.loads(cov_path.read_text(encoding="utf-8"))
    pct = float(data.get("totals", {}).get("percent_covered", 0.0))

    svg = render_coverage_svg(args.label, pct)
    Path(args.output).write_text(svg, encoding="utf-8")
    print(f"Generated {args.output} ({args.label}: {pct:.1f}%)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
