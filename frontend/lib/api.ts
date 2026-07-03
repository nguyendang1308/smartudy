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
    // A 401 on an authenticated request means the session is dead (expired token,
    // or the user no longer exists after a DB reset). Clear it and bounce to the
    // landing page so a stale token doesn't strand the user on onboarding. (We
    // gate on `auth` so a failed login — also 401 — doesn't redirect.)
    if (res.status === 401 && auth) {
      clearSession();
      if (typeof window !== "undefined") {
        const p = window.location.pathname;
        if (p !== "/" && p !== "/auth" && p !== "/verify") window.location.href = "/";
      }
    }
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

// ----- read-through cache for idempotent GETs --------------------------------
// Client-side nav (e.g. Học ⇄ Tiến độ) remounts pages, so each visit refires the
// page's useEffect fetch. A short TTL cache + in-flight de-duplication keeps that
// from hammering the backend: a cached value is reused within `ttl`, and parallel
// callers for the same path share one request. Module state survives SPA nav (but
// not a full reload), so the "Thử lại" buttons (which call location.reload) always
// hit the network fresh. Cleared on logout via clearSession().
const CACHE_TTL = 60_000; // 1 min — fresh enough for stats, kills nav spam
const cacheStore = new Map<string, { at: number; data: unknown }>();
const inflight = new Map<string, Promise<unknown>>();

function cachedGet<T>(path: string, ttl = CACHE_TTL): Promise<T> {
  const hit = cacheStore.get(path);
  if (hit && Date.now() - hit.at < ttl) return Promise.resolve(hit.data as T);

  const pending = inflight.get(path);
  if (pending) return pending as Promise<T>;

  const p = authGet<T>(path)
    .then((data) => {
      cacheStore.set(path, { at: Date.now(), data });
      return data;
    })
    .finally(() => {
      inflight.delete(path);
    });
  inflight.set(path, p);
  return p as Promise<T>;
}

// Drop cached reads. Call after a mutation that changes them, or pass no path to
// clear everything (e.g. on logout).
export function invalidateCache(path?: string) {
  if (path) {
    cacheStore.delete(path);
    inflight.delete(path);
  } else {
    cacheStore.clear();
    inflight.clear();
  }
}

// The 3 bot-protected endpoints accept an optional turnstileToken (Cloudflare
// Turnstile). The backend rejects with { code: "captcha_failed" } when required.
export function register(input: { email: string; password: string; name: string; turnstileToken?: string }) {
  return post<{ message: string; email: string }>("/auth/register", input);
}

export function verifyOtp(input: { email: string; code: string }) {
  return post<AuthResult>("/auth/verify-otp", input);
}

export function resendOtp(input: { email: string; turnstileToken?: string }) {
  return post<{ message: string }>("/auth/resend-otp", input);
}

export function login(input: { email: string; password: string; turnstileToken?: string }) {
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
  invalidateCache(); // don't leak one user's cached reads into the next session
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
  prompt: string;
  options: string[];
}

// One section of the placement test: a reading passage OR a listening audio clip,
// followed by its answer-free questions. audio_error=true means audio couldn't be
// generated (show a "đang tạo audio, thử lại" notice).
export interface PlacementSection {
  skill: string; // "reading" | "listening"
  passage?: string;
  audio_url?: string;
  audio_error?: boolean;
  questions: PlacementQuestion[];
}

export interface PlacementTest {
  test_id: string;
  sections: PlacementSection[];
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
  quests_today: { code: string; title: string; reward_xp: number; progress: number; target: number; completed: boolean }[];
  next_lesson: { node_id: string; title: string; skill: string; chapter: string; label: string } | null;
}

export interface JourneyNode {
  node_id: string;
  title: string;
  type: string;
  skill: string; // "reading" | "listening" | "" (checkpoint/boss/reward)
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

// Public URL that streams a companion's voice-preview WAV. Safe to drop straight
// into `new Audio(...)` / an <audio src> — the endpoint requires no auth header.
export function companionPreviewVoiceUrl(slug: string): string {
  return `${API_BASE}/companions/${encodeURIComponent(slug)}/preview-voice`;
}

// ----- companions (Character screen) -----
export interface Companion {
  id: string;
  slug: string;
  name: string;
  persona: string | null;
  avatar_url: string | null;
  sort_order: number;
}

export const getCompanions = () => cachedGet<{ companions: Companion[] }>("/companions");

// Change the user's active companion (reuses the onboarding setter; it just
// updates user_profiles.companion_id). Drops the cached Home read so the
// sidebar/greeting reflect the new companion on next visit.
export function changeCompanion(companion_id: string) {
  return setCompanion(companion_id).then((r) => {
    invalidateCache("/home");
    return r;
  });
}

export const getHome = () => cachedGet<HomePayload>("/home");
export const getJourney = () => cachedGet<JourneyMap>("/journey");
export const getQuestsToday = () => cachedGet<{ quests: HomePayload["quests_today"] }>("/quests/today");

// ===========================================================================
// Lesson (learning loop) — one journey node = one lesson.
// ===========================================================================

// What GET returns: questions WITHOUT answers (answer_index/explanation stay
// server-side until the lesson is submitted).
export interface LessonQuestion {
  id: string;
  prompt: string;
  options: string[];
}

export interface LessonPayload {
  node: { id: string; title: string; skill: string; type: string; part?: number };
  lesson: {
    part?: number; // 5|6 for grammar (Part 5 sentences / Part 6 cloze)
    passage?: string;
    audio_url?: string;
    transcript?: string; // listening only — shown after the learner answers
    questions: LessonQuestion[];
  };
}

// Per-question verdict for the "check as you go" (Listening) flow. Reveals ONE
// question's answer + explanation without recording an attempt or rewarding.
export interface CheckResult {
  is_correct: boolean;
  answer_index: number;
  explanation: string;
}

export const checkNodeAnswer = (nodeId: string, input: { question_id: string; choice_index: number }) =>
  authPost<CheckResult>(`/nodes/${encodeURIComponent(nodeId)}/check`, input);

export interface SubmitAnswer {
  question_id: string;
  choice_index: number;
}

// Per-question verdict, revealed only in the submit response.
export interface ReviewItem {
  question_id: string;
  your_choice: number;
  answer_index: number;
  is_correct: boolean;
  explanation: string;
}

export interface LessonQuestView {
  code: string;
  title: string;
  progress: number;
  target: number;
  completed: boolean;
  just_completed: boolean; // transitioned to completed on THIS submit
  reward_xp: number;
}

// A badge newly granted by this submission (drives the achievement celebration).
export interface EarnedBadge {
  code: string;
  title: string;
  icon: string;
}

export interface SubmitResult {
  correct: number;
  total: number;
  score: number;
  stars: number;
  xp_earned: number;
  xp_total: number;
  level: number;
  level_up: boolean;
  streak: number;
  quests: LessonQuestView[];
  badges: EarnedBadge[];
  next_node: { id: string; title: string } | null;
  review: ReviewItem[];
}

export const getNodeLesson = (nodeId: string) =>
  authGet<LessonPayload>(`/nodes/${encodeURIComponent(nodeId)}/lesson`);

// ===========================================================================
// Progress / analytics
// ===========================================================================

export interface ProgressOverview {
  band: string;
  level: number;
  xp: number;
  xp_into_level: number;
  xp_to_next: number;
  level_label: string;
  streak: number;
  longest_streak: number;
  lessons_done: number;
  total_time_min: number;
  overall_accuracy: number;
}

// One day of the accuracy series; reading/listening are null when that skill
// wasn't practised that day.
export interface AccuracyPoint {
  date: string; // YYYY-MM-DD
  reading: number | null;
  listening: number | null;
}

export interface SkillStat {
  skill: string; // "reading" | "listening"
  attempts: number;
  avg_accuracy: number;
}

export interface SessionView {
  attempt_id: string;
  date: string; // RFC3339
  node_title: string;
  skill: string;
  score: number;
  stars: number;
  correct: number;
  total: number;
  duration_sec: number;
}

export interface BadgeView {
  code: string;
  title: string;
  description: string;
  icon: string;
  earned: boolean;
  earned_at: string | null;
  progress: { current: number; target: number } | null;
}

export interface ProgressPayload {
  overview: ProgressOverview;
  accuracy: AccuracyPoint[];
  skills: SkillStat[];
  sessions: SessionView[];
  badges: BadgeView[];
}

export const getProgress = (range = 14) =>
  cachedGet<ProgressPayload>(`/progress?range=${encodeURIComponent(range)}`);

// ===========================================================================
// Profile settings
// ===========================================================================

// Update the daily study-time goal (minutes). Drops the cached Home read so the
// daily-goal ring reflects the new target on next visit.
export function setDailyGoal(minutes: number) {
  return authPost<{ ok: boolean; minutes: number }>("/me/daily-goal", { minutes }).then((r) => {
    invalidateCache("/home");
    return r;
  });
}

export function submitNode(nodeId: string, input: { answers: SubmitAnswer[]; duration_sec: number }) {
  return authPost<SubmitResult>(`/nodes/${encodeURIComponent(nodeId)}/submit`, input).then((r) => {
    // Completing a lesson changes XP/streak/quests/journey progress — drop the
    // cached Home & Journey reads so the next visit reflects the new state.
    invalidateCache("/home");
    invalidateCache("/journey");
    invalidateCache("/quests/today");
    return r;
  });
}
