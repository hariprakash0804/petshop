const MAX_SAMPLES = 500;

function calcPercentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return Number(sorted[idx]!.toFixed(2));
}

export class MetricsService {
  private totalRequests = 0;
  private errorRequests = 0;
  private readonly httpLatencies: number[] = [];
  private readonly dbLatencies: number[] = [];
  private readonly slowGraphqlOps: Array<{ operation: string; durationMs: number; timestamp: string }> = [];
  private readonly counters = new Map<string, number>();

  private pushSample(arr: number[], value: number): void {
    arr.push(value);
    if (arr.length > MAX_SAMPLES) {
      arr.shift();
    }
  }

  incrementCounter(key: string, by = 1): void {
    this.counters.set(key, (this.counters.get(key) ?? 0) + by);
  }

  getCounter(key: string): number {
    return this.counters.get(key) ?? 0;
  }

  recordHttpRequest(statusCode: number, durationMs: number): void {
    this.totalRequests += 1;
    if (statusCode >= 500) {
      this.errorRequests += 1;
    }
    this.pushSample(this.httpLatencies, durationMs);
  }

  recordGraphqlOperation(operationName: string | undefined, durationMs: number): void {
    const safeName = operationName && operationName.length <= 64 ? operationName : 'anonymous';
    if (durationMs >= 250) {
      this.slowGraphqlOps.unshift({
        operation: safeName,
        durationMs: Number(durationMs.toFixed(2)),
        timestamp: new Date().toISOString(),
      });
      if (this.slowGraphqlOps.length > 25) {
        this.slowGraphqlOps.pop();
      }
    }
  }

  recordDbLatency(durationMs: number): void {
    this.pushSample(this.dbLatencies, durationMs);
  }

  getSnapshot() {
    const sortedHttp = [...this.httpLatencies].sort((a, b) => a - b);
    const sortedDb = [...this.dbLatencies].sort((a, b) => a - b);
    return {
      totalRequests: this.totalRequests,
      errorRequests: this.errorRequests,
      errorRatePercent:
        this.totalRequests > 0
          ? Number(((this.errorRequests / this.totalRequests) * 100).toFixed(2))
          : 0,
      p50LatencyMs: calcPercentile(sortedHttp, 50),
      p95LatencyMs: calcPercentile(sortedHttp, 95),
      p99LatencyMs: calcPercentile(sortedHttp, 99),
      dbP95LatencyMs: calcPercentile(sortedDb, 95),
      slowGraphqlOps: [...this.slowGraphqlOps],
      paymentFailures: this.getCounter('payment.failures'),
      webhookFailures: this.getCounter('webhook.failures'),
      emailFailures: this.getCounter('email.failures'),
      storageFailures: this.getCounter('storage.failures'),
      authAnomalies: this.getCounter('security.auth_anomalies'),
      rateLimitHits: this.getCounter('security.rate_limit_hits'),
    };
  }

  reset(): void {
    this.totalRequests = 0;
    this.errorRequests = 0;
    this.httpLatencies.length = 0;
    this.dbLatencies.length = 0;
    this.slowGraphqlOps.length = 0;
    this.counters.clear();
  }
}

export const metricsService = new MetricsService();
