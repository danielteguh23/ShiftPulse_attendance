import { Platform } from 'react-native';
import Constants from 'expo-constants';
import {
  clearTokenPair,
  getAccessToken,
  getRefreshToken,
  saveTokenPair,
} from '@/services/tokenStorage';
import { MobileApiError, type ApiEnvelope } from '@/types/api';
import type { LoginResponseData } from '@/types/auth';

type SessionExpiredListener = () => void;

let onSessionExpired: SessionExpiredListener | null = null;
let refreshInFlight: Promise<string | null> | null = null;

export function setSessionExpiredListener(listener: SessionExpiredListener | null): void {
  onSessionExpired = listener;
}

export function resolveApiBaseUrl(): string {
  const configured = process.env.EXPO_PUBLIC_API_URL?.trim();
  if (configured) {
    return configured.replace(/\/+$/, '');
  }

  // Derive dev machine LAN IP from Expo Metro hostUri so physical devices reach port 3000 automatically.
  const hostUri = Constants.expoConfig?.hostUri;
  if (hostUri) {
    const host = hostUri.split(':')[0];
    if (host) {
      return `http://${host}:3000`;
    }
  }

  if (Platform.OS === 'web') {
    const webHost = globalThis.location?.hostname;
    if (webHost && webHost !== 'localhost' && webHost !== '127.0.0.1') {
      return `http://${webHost}:3000`;
    }
  }

  return 'http://localhost:3000';
}

async function refreshAccessTokenSingleFlight(): Promise<string | null> {
  if (refreshInFlight) {
    return refreshInFlight;
  }

  refreshInFlight = (async () => {
    const refreshToken = await getRefreshToken();
    if (!refreshToken) {
      return null;
    }

    try {
      const response = await fetch(`${resolveApiBaseUrl()}/api/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken }),
      });

      if (!response.ok) {
        await clearTokenPair();
        onSessionExpired?.();
        return null;
      }

      const envelope = (await response.json()) as ApiEnvelope<LoginResponseData>;
      if (!envelope.success) {
        await clearTokenPair();
        onSessionExpired?.();
        return null;
      }

      await saveTokenPair({
        accessToken: envelope.data.accessToken,
        refreshToken: envelope.data.refreshToken,
      });

      return envelope.data.accessToken;
    } catch {
      return null;
    }
  })().finally(() => {
    refreshInFlight = null;
  });

  return refreshInFlight;
}

export interface ApiRequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  headers?: Record<string, string>;
  requiresAuth?: boolean;
}

export async function apiRequest<T>(
  path: string,
  options: ApiRequestOptions = {},
  isRetry = false,
): Promise<T> {
  const { method = 'GET', body, headers = {}, requiresAuth = true } = options;
  const requestHeaders: Record<string, string> = {
    Accept: 'application/json',
    ...headers,
  };

  if (body !== undefined) {
    requestHeaders['Content-Type'] = 'application/json';
  }

  if (requiresAuth) {
    const token = await getAccessToken();
    if (token) {
      requestHeaders.Authorization = `Bearer ${token}`;
    }
  }

  const response = await fetch(`${resolveApiBaseUrl()}${path}`, {
    method,
    headers: requestHeaders,
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });

  if (response.status === 401 && requiresAuth && !isRetry) {
    const refreshedAccessToken = await refreshAccessTokenSingleFlight();
    if (refreshedAccessToken) {
      return apiRequest<T>(path, options, true);
    }
  }

  let parsedBody: ApiEnvelope<T> | null = null;
  try {
    parsedBody = (await response.json()) as ApiEnvelope<T>;
  } catch {
    throw new MobileApiError(
      response.status,
      'INVALID_SERVER_RESPONSE',
      'Respons server tidak dapat dibaca.',
    );
  }

  if (!response.ok || !parsedBody.success) {
    const errPayload = !parsedBody.success
      ? parsedBody.error
      : { code: 'HTTP_ERROR', message: `HTTP ${response.status}` };
    throw new MobileApiError(
      response.status,
      errPayload.code,
      errPayload.message,
      errPayload.details,
    );
  }

  return parsedBody.data;
}

export async function apiDownloadText(path: string): Promise<string> {
  const token = await getAccessToken();
  const response = await fetch(`${resolveApiBaseUrl()}${path}`, {
    method: 'GET',
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  });

  if (!response.ok) {
    throw new MobileApiError(
      response.status,
      'EXPORT_FAILED',
      'Gagal mengunduh laporan kehadiran.',
    );
  }

  return response.text();
}
