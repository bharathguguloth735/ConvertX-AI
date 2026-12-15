"""
ConvertXAI — Model Versioning & A/B Testing Framework for AI Providers
Features:
- Deterministic traffic splitting across Control and Treatment models
- Real-time telemetry: Latency, Token costs, Error rates, and User satisfaction
- Statistical significance evaluation: Welch's t-test / Z-test with p-value computation
- Dynamic experiment status lifecycle (ACTIVE, PAUSED, COMPLETED)
"""

import hashlib
import logging
import math
import time
from dataclasses import dataclass, field
from typing import Any, Dict, List, Optional

logger = logging.getLogger("convertxai.ai.ab_testing")


@dataclass
class VariantMetrics:
    variant_name: str
    model_name: str
    requests_count: int = 0
    total_latency_ms: float = 0.0
    total_tokens: int = 0
    positive_ratings: int = 0
    total_ratings: int = 0
    rating_scores: List[float] = field(default_factory=list)

    @property
    def avg_latency_ms(self) -> float:
        return round(self.total_latency_ms / max(self.requests_count, 1), 2)

    @property
    def satisfaction_rate(self) -> float:
        return round((self.positive_ratings / max(self.total_ratings, 1)) * 100, 2)

    @property
    def mean_rating(self) -> float:
        return round(sum(self.rating_scores) / max(len(self.rating_scores), 1), 2)


@dataclass
class AIExperiment:
    experiment_id: str
    name: str
    description: str
    control_model: str
    treatment_model: str
    traffic_split: float = 0.5  # 50% treatment
    status: str = "active"  # 'active', 'paused', 'completed'
    created_at: float = field(default_factory=time.time)
    control_metrics: VariantMetrics = field(init=False)
    treatment_metrics: VariantMetrics = field(init=False)

    def __post_init__(self):
        self.control_metrics = VariantMetrics(variant_name="control", model_name=self.control_model)
        self.treatment_metrics = VariantMetrics(variant_name="treatment", model_name=self.treatment_model)

    def route_user(self, user_or_session_id: str) -> str:
        """Deterministically routes a user or session to 'control' or 'treatment'."""
        key = f"{self.experiment_id}:{user_or_session_id}".encode()
        hash_val = int(hashlib.sha256(key).hexdigest()[:8], 16)
        normalized = (hash_val % 1000) / 1000.0
        return "treatment" if normalized < self.traffic_split else "control"

    def get_model_for_variant(self, variant: str) -> str:
        return self.treatment_model if variant == "treatment" else self.control_model

    def record_usage(self, variant: str, latency_ms: float, tokens: int):
        target = self.treatment_metrics if variant == "treatment" else self.control_metrics
        target.requests_count += 1
        target.total_latency_ms += latency_ms
        target.total_tokens += tokens

    def record_feedback(self, variant: str, score: float, is_positive: bool):
        target = self.treatment_metrics if variant == "treatment" else self.control_metrics
        target.total_ratings += 1
        if is_positive or score >= 4.0:
            target.positive_ratings += 1
        target.rating_scores.append(score)

    def compute_statistical_significance(self) -> Dict[str, Any]:
        """
        Calculates Welch's t-test and p-value for user ratings between Control and Treatment.
        """
        c_scores = self.control_metrics.rating_scores
        t_scores = self.treatment_metrics.rating_scores

        n_c = len(c_scores)
        n_t = len(t_scores)

        if n_c < 2 or n_t < 2:
            return {
                "statistically_significant": False,
                "p_value": 1.0,
                "message": "Insufficient sample size (minimum 2 ratings per variant required).",
                "winner": "none",
            }

        mean_c = sum(c_scores) / n_c
        mean_t = sum(t_scores) / n_t

        var_c = sum((x - mean_c) ** 2 for x in c_scores) / (n_c - 1)
        var_t = sum((x - mean_t) ** 2 for x in t_scores) / (n_t - 1)

        denom = math.sqrt((var_c / n_c) + (var_t / n_t))
        t_stat = (mean_t - mean_c) / max(denom, 1e-9)

        # Approximate two-tailed p-value via normal distribution approximation
        z = abs(t_stat)
        p_val = 2.0 * (1.0 - 0.5 * (1.0 + math.erf(z / math.sqrt(2.0))))
        p_val = round(max(0.0, min(1.0, p_val)), 4)

        is_significant = bool(p_val < 0.05)
        winner = (
            "treatment"
            if (is_significant and mean_t > mean_c)
            else ("control" if (is_significant and mean_c > mean_t) else "inconclusive")
        )

        return {
            "statistically_significant": is_significant,
            "t_statistic": round(t_stat, 3),
            "p_value": p_val,
            "control_mean": round(mean_c, 2),
            "treatment_mean": round(mean_t, 2),
            "winner": winner,
            "message": f"Experiment outcome: {winner} (p={p_val})"
            if is_significant
            else "No statistically significant difference observed yet.",
        }


class AIExperimentManager:
    """Singleton experimentation coordinator for ConvertX AI."""

    def __init__(self):
        self._experiments: Dict[str, AIExperiment] = {}
        # Prepopulate default production A/B experiment
        self.create_experiment(
            experiment_id="exp-claude-vs-gemini-v1",
            name="Claude 3.5 Sonnet vs Gemini 2.5 Flash Latency & Quality",
            description="Comparing synthesis depth, reasoning accuracy, and token latency between Anthropic and Google Gemini.",
            control_model="gemini-2.5-flash",
            treatment_model="claude-3-5-sonnet",
            traffic_split=0.5,
        )

    def create_experiment(
        self,
        experiment_id: str,
        name: str,
        description: str,
        control_model: str,
        treatment_model: str,
        traffic_split: float = 0.5,
    ) -> AIExperiment:
        exp = AIExperiment(
            experiment_id=experiment_id,
            name=name,
            description=description,
            control_model=control_model,
            treatment_model=treatment_model,
            traffic_split=traffic_split,
        )
        self._experiments[experiment_id] = exp
        return exp

    def get_experiment(self, experiment_id: str) -> Optional[AIExperiment]:
        return self._experiments.get(experiment_id)

    def list_experiments(self) -> List[Dict[str, Any]]:
        result = []
        for exp in self._experiments.values():
            sig = exp.compute_statistical_significance()
            result.append(
                {
                    "experiment_id": exp.experiment_id,
                    "name": exp.name,
                    "description": exp.description,
                    "status": exp.status,
                    "traffic_split": exp.traffic_split,
                    "control": {
                        "model": exp.control_model,
                        "requests": exp.control_metrics.requests_count,
                        "avg_latency_ms": exp.control_metrics.avg_latency_ms,
                        "satisfaction_rate": exp.control_metrics.satisfaction_rate,
                        "mean_rating": exp.control_metrics.mean_rating,
                    },
                    "treatment": {
                        "model": exp.treatment_model,
                        "requests": exp.treatment_metrics.requests_count,
                        "avg_latency_ms": exp.treatment_metrics.avg_latency_ms,
                        "satisfaction_rate": exp.treatment_metrics.satisfaction_rate,
                        "mean_rating": exp.treatment_metrics.mean_rating,
                    },
                    "significance": sig,
                }
            )
        return result


ai_experiment_manager = AIExperimentManager()
