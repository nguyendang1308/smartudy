// Thin client for the Smartudy backend auth API. Base URL comes from
// NEXT_PUBLIC_API_URL (defaults to the local Go server on :8080).

const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:8080";

export interface User {
  id: string;
  email: string;
  name: string;
  email_verified: boolean;
}

export interface AuthResult {
  token: string;
  user: User;
}

// Mirrors the backend's { error, code, retry_after?, need_verify? } envelope.
export class ApiError extends Error {
  code: string;
  status: number;
  retryAfter: number;
  needVerify: boolean;

  constructor(message: string, opts: { code?: string; status: number; retryAfter?: number; needVerify?: boolean }) {
    super(message);
    this.name = "ApiError";
    this.code = opts.code ?? "unknown";
    this.status = opts.status;
    this.retryAfter = opts.retryAfter ?? 0;
    this.needVerify = opts.needVerify ?? false;
  }
}

async function post<T>(path: string, body: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    // Network / server-down: surface a friendly, retryable error.
    throw new ApiError("Không kết nối được tới máy chủ. Vui lòng thử lại.", { code: "network_error", status: 0 });
  }

  const data = await res.json().catch(() => ({}) as Record<string, unknown>);
  if (!res.ok) {
    throw new ApiError(
      (data as { error?: string }).error || "Đã có lỗi xảy ra, vui lòng thử lại.",
      {
        code: (data as { code?: string }).code,
        status: res.status,
        retryAfter: (data as { retry_after?: number }).retry_after,
        needVerify: (data as { need_verify?: boolean }).need_verify,
      },
    );
  }
  return data as T;
}

export function register(input: { email: string; password: string; name: string }) {
  return post<{ message: string; email: string }>("/auth/register", input);
}

export function verifyOtp(input: { email: string; code: string }) {
  return post<AuthResult>("/auth/verify-otp", input);
}

export function resendOtp(input: { email: string }) {
  return post<{ message: string }>("/auth/resend-otp", input);
}

export function login(input: { email: string; password: string }) {
  return post<AuthResult>("/auth/login", input);
}

// ----- session (JWT in localStorage; refresh tokens are a later concern) -----
const TOKEN_KEY = "smartudy_token";
const USER_KEY = "smartudy_user";

export function saveSession(token: string, user: User) {
  if (typeof window === "undefined") return;
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(USER_KEY, JSON.stringify(user));
}

export function getToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(TOKEN_KEY);
}

export function getUser(): User | null {
  if (typeof window === "undefined") return null;
  const raw = localStorage.getItem(USER_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as User;
  } catch {
    return null;
  }
}

export function clearSession() {
  if (typeof window === "undefined") return;
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
}
