"""
ConvertXAI — High-Throughput Load & Performance Test Suite (Locust)
Simulates concurrent user conversion requests, AI endpoints, and health checks.

Usage:
    pip install locust
    locust -f scripts/load_testing/locustfile.py --host=http://localhost:8000
    locust -f scripts/load_testing/locustfile.py --headless -u 100 -r 10 --run-time 1m --host=http://localhost:8000
"""
from locust import HttpUser, task, between
import random


class ConvertXAIUser(HttpUser):
    wait_time = between(0.5, 2.0)

    def on_start(self):
        """Perform synthetic login or retrieve guest headers."""
        self.headers = {
            "Accept": "application/json",
            "User-Agent": "ConvertXAI-LoadTester/1.0",
        }

    @task(5)
    def check_health(self):
        """Verify baseline health check endpoint response time and 200 OK."""
        self.client.get("/health", headers=self.headers, name="/health")

    @task(3)
    def fetch_plans_and_pricing(self):
        """Simulate checkout pricing catalog retrieval."""
        self.client.get("/api/payments/currencies", headers=self.headers, name="/api/payments/currencies")

    @task(2)
    def simulate_ai_summary(self):
        """Simulate light AI summarization workload."""
        payload = {
            "text": "ConvertXAI is a high performance platform for converting and processing PDF, DOCX, and image files.",
            "style": "short",
        }
        self.client.post("/api/ai/summarize", json=payload, headers=self.headers, name="/api/ai/summarize")

    @task(2)
    def simulate_ai_classify(self):
        """Simulate document classification."""
        payload = {
            "text": "INVOICE #9821 Date: 2026-11-20 Total Due: $1,250.00 Terms: Net 30",
        }
        self.client.post("/api/ai/classify", json=payload, headers=self.headers, name="/api/ai/classify")
