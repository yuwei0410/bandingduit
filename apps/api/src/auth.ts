import { GraphQLError } from 'graphql';
import { type JWTPayload, jwtVerify } from 'jose';

export const MIN_SECRET_LENGTH = 32;

export interface AdminConfig {
  /** Shared with the website, which signs sessions with it. */
  sessionSecret: string;
  /** Numeric GitHub account IDs. Usernames can change hands, IDs cannot. */
  ownerIds: string[];
}

/** OWNER may change things, DEMO may look, NONE is everyone else. */
export interface Viewer {
  role: 'OWNER' | 'DEMO' | 'NONE';
  /** Null when nobody is signed in. */
  login: string | null;
}

const NOBODY: Viewer = { role: 'NONE', login: null };

/** Reads the admin settings. Without a safe secret, admin stays closed and the rest still works. */
export function readAdminConfig(env: NodeJS.ProcessEnv): AdminConfig | undefined {
  const sessionSecret = env.SESSION_SECRET ?? '';
  if (sessionSecret.length < MIN_SECRET_LENGTH) {
    console.warn(`Admin is off: SESSION_SECRET needs ${MIN_SECRET_LENGTH} characters or more.`);
    return undefined;
  }
  const ownerIds = (env.ADMIN_GITHUB_IDS ?? '').split(',').map((id) => id.trim());
  return { sessionSecret, ownerIds: ownerIds.filter((id) => /^\d+$/.test(id)) };
}

/** Opens a token that the website signed for this purpose. Anything doubtful opens as nothing. */
async function openToken(
  authorization: string | null,
  audience: 'bandingduit-api' | 'bandingduit-visitor',
  config?: AdminConfig,
): Promise<JWTPayload | undefined> {
  const token = authorization?.match(/^Bearer (.+)$/)?.[1];
  if (!token || !config) return undefined;
  try {
    const { payload } = await jwtVerify(token, new TextEncoder().encode(config.sessionSecret), {
      algorithms: ['HS256'],
      issuer: 'bandingduit-web',
      audience,
      requiredClaims: ['sub', 'exp'],
    });
    return payload;
  } catch {
    return undefined;
  }
}

/** Works out who is asking from the Authorization header. Anything doubtful is nobody. */
export async function readViewer(
  authorization: string | null,
  config?: AdminConfig,
): Promise<Viewer> {
  const session = await openToken(authorization, 'bandingduit-api', config);
  if (!config || typeof session?.login !== 'string') return NOBODY;
  const { sub = '', login } = session;
  if (sub === 'demo') return { role: 'DEMO', login };
  return { role: config.ownerIds.includes(sub) ? 'OWNER' : 'NONE', login };
}

/**
 * The visitor the website vouches for, as a keyed hash of their internet address. Null for anyone
 * who calls the API directly. This never opens admin.
 */
export async function readVisitor(
  authorization: string | null,
  config?: AdminConfig,
): Promise<string | null> {
  return (await openToken(authorization, 'bandingduit-visitor', config))?.sub || null;
}

function refuse(viewer: Viewer): never {
  throw viewer.login === null
    ? new GraphQLError('Please sign in.', { extensions: { code: 'UNAUTHENTICATED' } })
    : new GraphQLError('This account may not do that.', { extensions: { code: 'FORBIDDEN' } });
}

export function requireReader(viewer: Viewer): void {
  if (viewer.role === 'NONE') refuse(viewer);
}

export function requireOwner(viewer: Viewer): void {
  if (viewer.role !== 'OWNER') refuse(viewer);
}

export function requireVisitor(visitor: string | null): asserts visitor is string {
  if (!visitor) refuse(NOBODY);
}
