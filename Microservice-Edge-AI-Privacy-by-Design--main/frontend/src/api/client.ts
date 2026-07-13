import axios from 'axios';
import type { IncentiveRequest, IncentiveResponse, BenchmarkReport } from '../types/api';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL ?? 'http://localhost:8080',
  headers: { 'Content-Type': 'application/json' },
});

export const generateIncentive = (req: IncentiveRequest): Promise<IncentiveResponse> =>
  api.post<IncentiveResponse>('/api/v1/incentive', req).then(r => r.data);

export const runBenchmark = (n: number, concurrency: number): Promise<BenchmarkReport> =>
  api.post<BenchmarkReport>(`/api/v1/benchmark?n=${n}&concurrency=${concurrency}`).then(r => r.data);
