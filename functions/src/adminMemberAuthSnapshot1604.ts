// #1604 candidate: exact, single-target, read-only Auth metadata.
// No member content, account email, provider tokens, password hash or profile write.
type AuthRecord = {
  uid: string;
  providerData: ReadonlyArray<{ providerId: string }>;
  emailVerified: boolean;
  disabled: boolean;
  metadata: { creationTime?: string; lastSignInTime?: string };
};
export type MemberAuthSnapshot = {
  targetUid: string;
  checkedAt: number;
  exists: false;
} | {
  targetUid: string;
  checkedAt: number;
  exists: true;
  providerIds: string[];
  emailVerified: boolean;
  disabled: boolean;
  createdAt: number | null;
  lastSignInAt: number | null;
};
const timeMs = (value?: string) => {
  const ms = Date.parse(value || '');
  return Number.isFinite(ms) && ms > 0 ? ms : null;
};
export const isValidMemberAuthTarget = (target: unknown): target is string =>
  typeof target === 'string' && target.length > 0 && target.length <= 128 && target.trim() === target;

export async function readAdminMemberAuthSnapshot<Request>(
  request: Request,
  targetUid: string,
  dependencies: {
    authorize: (request: Request) => Promise<unknown>;
    readAuthUser: (uid: string) => Promise<AuthRecord>;
    now?: () => number;
  },
): Promise<MemberAuthSnapshot> {
  // Authorization always precedes target lookup, including absent accounts.
  await dependencies.authorize(request);
  const checkedAt = dependencies.now || Date.now;
  try {
    const user = await dependencies.readAuthUser(targetUid);
    if (user.uid !== targetUid) throw new Error('Auth target mismatch');
    return {
      targetUid,
      checkedAt: checkedAt(),
      exists: true,
      providerIds: [...new Set((user.providerData || []).map(p => p.providerId).filter(Boolean))],
      emailVerified: user.emailVerified,
      disabled: user.disabled,
      createdAt: timeMs(user.metadata.creationTime),
      lastSignInAt: timeMs(user.metadata.lastSignInTime),
    };
  } catch (error) {
    if ((error as { code?: string })?.code === 'auth/user-not-found') {
      return { targetUid, checkedAt: checkedAt(), exists: false };
    }
    throw error;
  }
}
