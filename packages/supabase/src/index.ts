export {
  createSupabaseClient,
  MockSupabaseClient,
  SupabaseCloudClient,
  type AuthSession,
  type HostProfile,
  type MagicLinkResult,
  type SupabaseClient,
} from "./client";
export {
  AUTH_CALLBACK_PATH,
  authCallbackUrl,
  isSupabaseAdminConfigured,
  isSupabaseConfigured,
  readAppUrlFromProcess,
  readSupabaseEnvFromProcess,
  type SupabaseEnv,
} from "./env";
export {
  proposeStartsAt,
  sessionRowToUpcoming,
  slugifyTitle,
  type SessionRow,
} from "./map";
