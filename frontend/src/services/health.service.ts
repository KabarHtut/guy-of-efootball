import { apiFetch } from '../lib/api/client';

export interface HealthStatus {
    status: string;
}

export function getHealthStatus(): Promise<HealthStatus> {
    return apiFetch<HealthStatus>('/health');
}