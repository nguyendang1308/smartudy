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

async function request<T>(method: string, path: string, body?: unknown, auth = false): Promise<T> {
  const headers: Record<string, string> = {};
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (auth) {
    const token = getToken();
    if (token) headers["Authorization"] = `Bearer ${token}`;
  }

  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    // Network / server-down: surface a friendly, retryable error.
    throw new ApiError("Không kết nối được tới máy chủ. Vui lòng thử lại.", { code: "network_error", status: 0 });
  }

  const data = await res.json().catch(() => ({}) as Record<string, unknown>);
  if (!res.ok) {
    // Expired/invalid session: clear it so guards bounce to /auth.
    if (res.status === 401) clearSession();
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

function post<T>(path: string, body: unknown): Promise<T> {
  return request<T>("POST", path, body, false);
}

// Authenticated helpers (attach the JWT; clear session on 401).
function authGet<T>(path: string): Promise<T> {
  return request<T>("GET", path, undefined, true);
}
function authPost<T>(path: string, body?: unknown): Promise<T> {
  return request<T>("POST", path, body, true);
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

// ===========================================================================
// Onboarding
// ===========================================================================

export interface BandInfo {
  level_code: string;
  range: string;
  label: string;
  cefr: string;
}

export interface OnboardingOptions {
  certificates: { id: string; code: string; name: string }[];
  skills: { id: string; code: string; name: string; active: boolean }[];
  companions: { id: string; slug: string; name: string; avatar_url: string | null }[];
}

export interface OnboardingStatus {
  step: string;
  onboarded: boolean;
  certificate_id: string | null;
  cert_mode: number;
  self_assessments: { skill_id: string; score: number }[];
  need_test: boolean;
  expected_band?: BandInfo;
  current_band: string | null;
  companion_id: string | null;
}

export interface SelfAssessmentResult {
  need_test: boolean;
  expected_band: BandInfo;
  questions_per_skill: number;
}

export interface PlacementQuestion {
  id: string;
  skill_id: string;
  prompt: string;
  options: string[];
  context: string; // reading passage / listening transcript the question is about
}

export interface PlacementTest {
  test_id: string;
  questions: PlacementQuestion[];
  fallback_used: boolean;
}

export interface PlacementResult {
  band: string;
  level_label: string;
  cefr: string;
  range: string;
  correct: number;
  total: number;
}

export const getOnboardingStatus = () => authGet<OnboardingStatus>("/onboarding/status");
export const getOnboardingOptions = () => authGet<OnboardingOptions>("/onboarding/options");
export const setTarget = (input: { certificate_id: string; cert_mode: number }) =>
  authPost<{ ok: boolean }>("/onboarding/target", input);
export const submitSelfAssessment = (assessments: { skill_id: string; score: number }[]) =>
  authPost<SelfAssessmentResult>("/onboarding/self-assessment", { assessments });
export const generatePlacement = () => authPost<PlacementTest>("/onboarding/placement-test");
export const submitPlacement = (input: { test_id: string; answers: { question_id: string; choice_index: number }[] }) =>
  authPost<PlacementResult>("/onboarding/placement-test/submit", input);
export const skipTest = () => authPost<{ band: string; level_label: string; cefr: string; range: string }>("/onboarding/skip-test");
export const setCompanion = (companion_id: string) =>
  authPost<{ ok: boolean }>("/onboarding/companion", { companion_id });
export const completeOnboarding = () =>
  authPost<{ band: BandInfo; companion: { id: string; slug: string; name: string }; first_node: { id: string; title: string; node_type: string } }>(
    "/onboarding/complete",
  );

// ===========================================================================
// Home / Journey
// ===========================================================================

export interface HomePayload {
  companion: { name: string; avatar_url: string | null; greeting: string };
  profile: { current_band: string; level_label: string };
  stats: { xp: number; level: number; xp_into_level: number; xp_to_next: number; streak: number };
  daily_goal: { target_min: number; progress_min: number };
  quests_today: { title: string; reward_xp: number; progress: number; target: number; completed: boolean }[];
  next_lesson: { node_id: string; title: string; skill: string; chapter: string; label: string } | null;
}

export interface JourneyNode {
  node_id: string;
  title: string;
  type: string;
  order: number;
  status: "locked" | "active" | "done";
  stars: number | null;
  is_current: boolean;
}

export interface JourneyChapter {
  unit_id: string;
  title: string;
  level_range: string;
  order: number;
  chapter_progress: string;
  nodes: JourneyNode[];
}

export interface JourneyMap {
  chapters: JourneyChapter[];
  current_node_id: string | null;
}

export const getHome = () => authGet<HomePayload>("/home");
export const getJourney = () => authGet<JourneyMap>("/journey");
export const getQuestsToday = () => authGet<{ quests: HomePayload["quests_today"] }>("/quests/today");
