export interface IncentiveRequest {
  userUuid: string;
  sourceSector: 'RETAIL' | 'HEALTH' | 'TRANSPORT';
  targetSector: 'RETAIL' | 'HEALTH' | 'TRANSPORT';
  availablePoints: number;
  languageCode: 'fr' | 'en' | 'camfranglais' | 'pidgin';
  region: string;
}

export interface IncentiveResponse {
  messageTemplate: string;
  incentiveScore: number;
  detectedTone: string;
  activeEventType: string | null;
  processingTimeMs: number;
}

export interface BenchmarkReport {
  totalRequests: number;
  avgLatencyMs: number;
  p95LatencyMs: number;
  p99LatencyMs: number;
  maxLatencyMs: number;
  minLatencyMs: number;
  throughputRps: number;
  heapUsedMb: number;
  heapMaxMb: number;
  piiLeakCount: number;
  guardrailTriggers: number;
  slmFallbackCount: number;
}
