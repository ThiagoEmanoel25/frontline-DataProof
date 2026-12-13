import 'server-only';
import { createHash, randomBytes } from 'node:crypto';
import { ObjectId } from 'mongodb';
import { col, db } from './db';
import { getOwnAttempt, NotFoundError } from './learning';
import type { Session } from './session';

const HANDOFF_LIFETIME_MS = 5 * 60 * 1000;
export const isAttemptId = (value: string): boolean => /^[a-f0-9]{24}$/i.test(value);
export const isHandoffToken = (value: string): boolean => /^[a-f0-9]{64}$/i.test(value);
const digest = (token: string) => createHash('sha256').update(token).digest('hex');

/** O cookie da sessão nunca é colocado na URL ou no arquivo .seb. */
export async function createSebHandoff(session: Session, attemptId: string): Promise<string | null> {
  if (!isAttemptId(attemptId)) return null;
  const attempt = await getOwnAttempt(session, attemptId).catch(error => {
    if (error instanceof NotFoundError) return null;
    throw error;
  });
  if (!attempt || attempt.state !== 'in_progress' || !attempt.userId.equals(session.userId)) return null;

  const token = randomBytes(32).toString('hex');
  await col.sebHandoffs(await db()).insertOne({
    _id: digest(token), attemptId: attempt._id, userId: session.userId,
    expiresAt: new Date(Date.now() + HANDOFF_LIFETIME_MS),
  });
  return token;
}

/** O filtro e a exclusão no mesmo comando garantem que apenas uma sessão o consuma. */
export async function consumeSebHandoff(attemptId: string, token: string): Promise<Session | null> {
  if (!isAttemptId(attemptId) || !isHandoffToken(token)) return null;
  const database = await db();
  const handoff = await col.sebHandoffs(database).findOneAndDelete({
    _id: digest(token), attemptId: new ObjectId(attemptId), expiresAt: { $gt: new Date() },
  });
  if (!handoff) return null;
  const attempt = await col.attempts(database).findOne({
    _id: handoff.attemptId, userId: handoff.userId, state: 'in_progress',
  });
  if (!attempt) return null;
  const user = await col.users(database).findOne({ _id: handoff.userId });
  if (!user) return null;
  return { userId: user._id, role: user.role, name: user.name };
}
