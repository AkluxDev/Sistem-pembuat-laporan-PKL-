# backend/ai/metrics.py
import time
from typing import Dict, Any

class AIMetricsCollector:
    def __init__(self):
        self.request_count = 0
        self.total_tokens_used = 0
        self.cache_hits = 0
        self.cache_misses = 0
        self.latencies = []
        self.errors_count = 0

    def record_request(self, tokens_used: int, latency_ms: float, cache_hit: bool = False, error: bool = False):
        self.request_count += 1
        self.total_tokens_used += tokens_used
        self.latencies.append(latency_ms)
        if cache_hit:
            self.cache_hits += 1
        else:
            self.cache_misses += 1
        if error:
            self.errors_count += 1

    def get_summary(self) -> Dict[str, Any]:
        avg_latency = sum(self.latencies) / len(self.latencies) if self.latencies else 0.0
        cache_hit_rate = self.cache_hits / (self.cache_hits + self.cache_misses) if (self.cache_hits + self.cache_misses) > 0 else 0.0
        return {
            "total_requests": self.request_count,
            "total_tokens_used": self.total_tokens_used,
            "avg_latency_ms": round(avg_latency, 2),
            "cache_hit_rate": round(cache_hit_rate * 100, 2),
            "error_rate": round((self.errors_count / self.request_count * 100) if self.request_count > 0 else 0.0, 2),
            "system_health": "Healthy" if self.errors_count == 0 or (self.errors_count / self.request_count) < 0.05 else "Degraded"
        }

metrics_collector = AIMetricsCollector()
