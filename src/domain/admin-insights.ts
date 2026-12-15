import type { CandidateAnswers } from './contracts';
import { withoutLegacyPracticeQuestions, type GeneratedExam } from './question-generator';
import type { GradedCorrection } from './ai-correction';
import { normalizeAiCorrectionStatus, type AiCorrectionStatus, type StoredAiCorrectionStatus } from './ai-correction-status';
import type { DefenseEvaluation } from './defense-evaluation';
import { TRACK_IDS, type TrackId } from './tracks';

export type InsightAttempt = {
  id: string;
  userId: string;
  trackId: TrackId;
  privateExam?: GeneratedExam;
  candidateAnswers?: CandidateAnswers;
};
export type InsightCorrection = { attemptId: string; grade: GradedCorrection };

type CriterionResult = { trackId: TrackId; bankVersion: string; rubricVersion: string; questionId: string; criterionId: string; label: string; earned: number; maximum: number };

export type AiReviewInput = {
  attempts: { id: string; userId: string; trackId: TrackId }[];
  corrections: { attemptId: string; status: StoredAiCorrectionStatus; manipulation?: GradedCorrection['manipulation'] }[];
  defenses: { attemptId: string; evaluation: Pick<DefenseEvaluation, 'points' | 'criteria'> }[];
};
const MAX_REVIEW_ROWS = 50;

/** O que a IA avaliou em cada tentativa. Avisos e falhas vêm antes, para o corte de linhas não os esconder. */
export function summarizeAiReviews({ attempts, corrections, defenses }: AiReviewInput) {
  const correctionOf = new Map(corrections.map((item) => [item.attemptId, item]));
  const defenseOf = new Map(defenses.map((item) => [item.attemptId, item.evaluation]));
  const counts: Record<AiCorrectionStatus, number> = { queued: 0, completed: 0, infra_failure: 0 };
  const rows = attempts.flatMap((attempt) => {
    const correction = correctionOf.get(attempt.id);
    const defense = defenseOf.get(attempt.id);
    if (!correction && !defense) return [];
    const status = correction ? normalizeAiCorrectionStatus(correction.status) : null;
    if (status) counts[status]++;
    return [{
      attemptId: attempt.id, userId: attempt.userId, trackId: attempt.trackId, status,
      manipulationEvidence: correction?.manipulation?.detected ? correction.manipulation.evidence : null,
      defense: defense ? { points: defense.points, criteria: defense.criteria.map(({ id, score }) => ({ id, score })) } : null,
    }];
  });
  const priority = (row: (typeof rows)[number]) => (row.manipulationEvidence !== null ? 0 : row.status === 'infra_failure' ? 1 : 2);
  return { counts, total: rows.length,
    manipulations: rows.filter((row) => row.manipulationEvidence !== null).length,
    rows: rows.sort((a, b) => priority(a) - priority(b)).slice(0, MAX_REVIEW_ROWS) };
}

/** Resume somente resultados, sem devolver justificativas, gabarito ou rubricas completas. */
export function summarizeAdminInsights(attempts: InsightAttempt[], corrections: InsightCorrection[]) {
  const byAttempt = new Map(corrections.map((correction) => [correction.attemptId, correction.grade]));
  const popularity = TRACK_IDS.map((trackId) => {
    const selected = attempts.filter((attempt) => attempt.trackId === trackId);
    return { trackId, attempts: selected.length, candidates: new Set(selected.map((attempt) => attempt.userId)).size };
  });
  const candidateRows = new Map<string, { userId: string; trackId: TrackId; successes: number; errors: number; assessed: number; majorSuccess: string; majorError: string; successRatio: number; errorRatio: number }>();
  const criteria: CriterionResult[] = [];
  let correctedAttempts = 0;

  for (const attempt of attempts) {
    const grade = byAttempt.get(attempt.id);
    const exam = attempt.privateExam;
    if (!grade || !exam || !attempt.candidateAnswers || exam.profile !== attempt.trackId
      || grade.questionBankVersion !== exam.questionBankVersion) continue;
    correctedAttempts++;
    const answers = new Map(attempt.candidateAnswers.filter((answer) => answer.kind === 'analysis').map((answer) => [answer.questionId, answer]));
    let successes = 0;
    let errors = 0;
    let assessed = 0;
    const successesByItem: { label: string; ratio: number }[] = [];
    const errorsByItem: { label: string; ratio: number }[] = [];
    // Questões `practice` de tentativas antigas ficam fora: a prova atual só tem análise.
    for (const question of withoutLegacyPracticeQuestions(exam).questions) {
      const answer = answers.get(question.id);
      if (!answer || answer.selectedOptionId === null) continue;
      assessed++;
      const label = `Análise: ${question.id}`;
      const correct = answer.selectedOptionId === question.correctOptionId;
      if (correct) {
        successes++;
        successesByItem.push({ label, ratio: 1 });
      } else {
        errors++;
        errorsByItem.push({ label, ratio: 0 });
      }
      criteria.push({ trackId: attempt.trackId, bankVersion: exam.questionBankVersion,
        rubricVersion: question.rubric.version, questionId: question.id, criterionId: 'alternativa',
        label, earned: correct ? 1 : 0, maximum: 1 });
    }
    const candidateKey = JSON.stringify([attempt.userId, attempt.trackId]);
    const candidate = candidateRows.get(candidateKey) ?? { userId: attempt.userId, trackId: attempt.trackId,
      successes: 0, errors: 0, assessed: 0, majorSuccess: '—', majorError: '—', successRatio: -1, errorRatio: 2 };
    candidate.successes += successes;
    candidate.errors += errors;
    candidate.assessed += assessed;
    const majorSuccess = successesByItem.sort((a, b) => b.ratio - a.ratio)[0];
    if (majorSuccess && majorSuccess.ratio > candidate.successRatio) {
      candidate.majorSuccess = majorSuccess.label;
      candidate.successRatio = majorSuccess.ratio;
    }
    const majorError = errorsByItem.sort((a, b) => a.ratio - b.ratio)[0];
    if (majorError && majorError.ratio < candidate.errorRatio) {
      candidate.majorError = majorError.label;
      candidate.errorRatio = majorError.ratio;
    }
    candidateRows.set(candidateKey, candidate);
  }

  const grouped = new Map<string, { trackId: TrackId; bankVersion: string; questionId: string; label: string; attempts: number; ratioSum: number }>();
  for (const item of criteria) {
    const key = JSON.stringify([item.trackId, item.bankVersion, item.rubricVersion, item.questionId, item.criterionId]);
    const row = grouped.get(key) ?? { trackId: item.trackId, bankVersion: item.bankVersion, questionId: item.questionId, label: item.label, attempts: 0, ratioSum: 0 };
    row.attempts++;
    row.ratioSum += item.earned / item.maximum;
    grouped.set(key, row);
  }
  const criterionRows = [...grouped.values()].map((item) => ({
    trackId: item.trackId, bankVersion: item.bankVersion, questionId: item.questionId, label: item.label,
    attempts: item.attempts, averagePercent: Math.round(item.ratioSum / item.attempts * 100),
  }));
  return { popularity, correctedAttempts,
    strongest: criterionRows.filter((item) => item.averagePercent >= 80).sort((a, b) => b.averagePercent - a.averagePercent).slice(0, 5),
    weakest: criterionRows.filter((item) => item.averagePercent < 50).sort((a, b) => a.averagePercent - b.averagePercent).slice(0, 5),
    candidates: [...candidateRows.values()].sort((a, b) => b.errors - a.errors).slice(0, 30),
    totalCandidates: candidateRows.size };
}
