import { API_BASE_URL, API_RETRIES, API_TIMEOUT_MS, SECURE_STORE_KEYS, SECURE_STORE_OPTIONS } from "./config";
import * as SecureStore from "expo-secure-store";

type TokenRefreshHandler = (token: string, requestToken: string) => Promise<void>;
let onTokenRefreshed: TokenRefreshHandler | null = null;
let onUnauthorized: ((requestToken?: string) => void) | null = null;

export const setTokenRefreshedCallback = (cb: TokenRefreshHandler) => {
  onTokenRefreshed = cb;
};

export const setUnauthorizedCallback = (cb: (requestToken?: string) => void) => {
  onUnauthorized = cb;
};

interface FetchOptions extends RequestInit {
  headers?: Record<string, string>;
  timeoutMs?: number;
  retries?: number;
  retryDelayMs?: number;
  publicRequest?: boolean;
}

type ApiErrorKind = "http" | "timeout" | "network" | "unknown";

export class ApiClientError extends Error {
  kind: ApiErrorKind;
  status?: number;

  constructor(message: string, kind: ApiErrorKind, status?: number) {
    super(message);
    this.name = "ApiClientError";
    this.kind = kind;
    this.status = status;
  }
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const getErrorMessage = (data: unknown, fallback: string): string => {
  if (typeof data === "object" && data !== null) {
    if ("errors" in data && Array.isArray((data as any).errors) && (data as any).errors.length > 0) {
      const firstError = (data as any).errors[0];
      if (typeof firstError === "object" && firstError !== null && "message" in firstError) {
        const message = firstError.message;
        if (typeof message === "string" && message.trim()) {
          return message;
        }
      }
    }

    if ("message" in data) {
      const message = (data as { message?: unknown }).message;
      if (typeof message === "string" && message.trim()) {
        return message;
      }
    }
  }

  return fallback;
};

const parseResponse = async (response: Response): Promise<unknown> => {
  const text = await response.text();

  if (!text) {
    return null;
  }

  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
};

const shouldRetry = (
  error: ApiClientError,
  attempt: number,
  retries: number,
): boolean => {
  if (attempt >= retries) {
    return false;
  }

  if (error.kind === "timeout" || error.kind === "network") {
    return true;
  }

  return (
    error.kind === "http" &&
    typeof error.status === "number" &&
    error.status >= 500
  );
};

const normalizeError = (error: unknown): ApiClientError => {
  if (error instanceof ApiClientError) {
    return error;
  }

  if (error instanceof Error && error.name === "AbortError") {
    return new ApiClientError("Request timed out.", "timeout");
  }

  if (error instanceof TypeError) {
    return new ApiClientError(
      "Network error. Check that the backend is reachable.",
      "network",
    );
  }

  return new ApiClientError("Unexpected API error.", "unknown");
};

export const isApiClientError = (error: unknown): error is ApiClientError =>
  error instanceof ApiClientError;

export const apiClient = async <T>(
  endpoint: string,
  options: FetchOptions = {},
): Promise<T> => {
  const url = `${API_BASE_URL}${endpoint}`;
  const timeoutMs = options.timeoutMs ?? API_TIMEOUT_MS;
  const retries = options.retries ?? API_RETRIES;
  const retryDelayMs = options.retryDelayMs ?? 500;

  const defaultHeaders: Record<string, string> = {
    "Content-Type": "application/json",
    "Cache-Control": "no-cache",
    "Pragma": "no-cache",
    "Expires": "0",
  };

  let requestToken: string | null = null;
  if (!options.publicRequest) {
    try {
      requestToken = await SecureStore.getItemAsync(SECURE_STORE_KEYS.ACCESS_TOKEN, SECURE_STORE_OPTIONS);
      if (requestToken) defaultHeaders["Authorization"] = `Bearer ${requestToken}`;
    } catch {
      console.error("Failed to retrieve the Vestro session credential");
    }
  }

  const {
    timeoutMs: _timeoutMs,
    retries: _retries,
    retryDelayMs: _retryDelayMs,
    publicRequest: _publicRequest,
    ...restOptions
  } = options;

  const config: RequestInit = {
    ...restOptions,
    headers: {
      ...defaultHeaders,
      ...options.headers,
    },
  };

  for (let attempt = 0; attempt <= retries; attempt += 1) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetch(url, {
        ...config,
        signal: controller.signal,
      });

      // Extract and handle refreshed token
      const refreshedToken = response.headers.get("x-refreshed-token");
      if (refreshedToken && requestToken) {
        try {
          await onTokenRefreshed?.(refreshedToken, requestToken);
        } catch {
          console.error("Failed to save the refreshed session credential");
        }
      }

      const data = await parseResponse(response);

      if (!response.ok) {
        if (response.status === 401 && requestToken) {
          onUnauthorized?.(requestToken);
        }
        throw new ApiClientError(
          getErrorMessage(data, "An error occurred during the request."),
          "http",
          response.status,
        );
      }

      return data as T;
    } catch (error) {
      const normalizedError = normalizeError(error);

      if (shouldRetry(normalizedError, attempt, retries)) {
        await wait(retryDelayMs * (attempt + 1));
        continue;
      }

      if (
        normalizedError.kind !== "http" ||
        !normalizedError.status ||
        normalizedError.status >= 500
      ) {
        console.error(`API Error on ${endpoint}:`, normalizedError);
      }
      throw normalizedError;
    } finally {
      clearTimeout(timeoutId);
    }
  }

  throw new ApiClientError("Request failed after retries.", "unknown");
};
