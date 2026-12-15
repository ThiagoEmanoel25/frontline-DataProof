import 'server-only';
import { ObjectId } from 'mongodb';
import { summarizeAdminInsights, summarizeAiReviews } from '@/domain/admin-insights';
import { A7_MAX_AUTOMATIC_CALLS } from './ai-correction';
import { col, db } from './db';
import { requireAdmin } from './session';

const LOOKBACK_DAYS = 90;
const MAX_ATTEMPTS = 500;

/** Leitura limitada e acionada somente pela página administrativa. */
export async function getAdminInsights() {
  await requireAdmin();
  const database = await db();
  const since = new Date(Date.now() - LOOKBACK_DAYS * 24 * 60 * 60 * 1000);
  const filter = { createdAt: { $gte: since } };
  const [totalAttempts, attempts] = await Promise.all([
    col.attempts(database).countDocuments(filter),
    col.attempts(database).find(filter, { projection: {
      userId: 1, trackId: 1, privateExam: 1, candidateAnswers: 1,
    } }).sort({ createdAt: -1 }).limit(MAX_ATTEMPTS).toArray(),
  ]);
  const ids = attempts.map((attempt) => attempt._id);
  const [corrections, submissions, budget] = await Promise.all([
    ids.length ? col.aiCorrections(database).find(
      { _id: { $in: ids } }, { projection: { status: 1, grade: 1 } },
    ).toArray() : [],
    // Da mais antiga para a mais nova: se houver mais de uma entrega avaliada, vale a última.
    ids.length ? col.submissions(database).find(
      { attemptId: { $in: ids }, defenseEvaluation: { $exists: true } }, { projection: { attemptId: 1, defenseEvaluation: 1 } },
    ).sort({ createdAt: 1 }).toArray() : [],
    col.aiBudget(database).findOne({ _id: 'a7' }),
  ]);
  const summary = summarizeAdminInsights(
    attempts.map((attempt) => ({ id: attempt._id.toHexString(), userId: attempt.userId.toHexString(),
      trackId: attempt.trackId, privateExam: attempt.privateExam, candidateAnswers: attempt.candidateAnswers })),
    corrections.filter((item) => item.status === 'completed' && item.grade).map((item) => ({ attemptId: item._id.toHexString(), grade: item.grade! })),
  );
  const reviews = summarizeAiReviews({
    attempts: attempts.map((attempt) => ({ id: attempt._id.toHexString(), userId: attempt.userId.toHexString(), trackId: attempt.trackId })),
    corrections: corrections.map((item) => ({ attemptId: item._id.toHexString(), status: item.status, manipulation: item.grade?.manipulation })),
    defenses: submissions.filter((item) => item.defenseEvaluation)
      .map((item) => ({ attemptId: item.attemptId.toHexString(), evaluation: item.defenseEvaluation! })),
  });
  const candidateIds = [...new Set([...summary.candidates, ...reviews.rows].map((item) => item.userId))].map((id) => new ObjectId(id));
  const users = candidateIds.length ? await col.users(database).find(
    { _id: { $in: candidateIds } }, { projection: { name: 1, email: 1 } },
  ).toArray() : [];
  const names = new Map(users.map((user) => [user._id.toHexString(), { name: user.name, email: user.email }]));
  const withName = <T extends { userId: string }>(item: T) => ({ ...item,
    name: names.get(item.userId)?.name ?? 'Candidato removido',
    email: names.get(item.userId)?.email ?? '',
  });
  return { ...summary, since, totalAttempts, sampledAttempts: attempts.length,
    displayedCandidates: summary.candidates.length,
    candidates: summary.candidates.map(withName),
    reviews: { ...reviews, rows: reviews.rows.map(withName) },
    aiCalls: { used: budget?.requests ?? 0, limit: A7_MAX_AUTOMATIC_CALLS } };
}
