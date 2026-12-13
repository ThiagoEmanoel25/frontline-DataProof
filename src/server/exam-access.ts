import type { Session } from './session';
import { isExamBrowserUserAgent } from '@/domain/exam-browser';

/** Handoff assinado no cookie da tentativa; o cliente Windows legado aguarda C7. */
export function canUseExam(session: Session, attemptId: string, userAgent: string | null): boolean {
  return session.examAttemptId === attemptId
    || (/Windows NT/.test(userAgent ?? '') && isExamBrowserUserAgent(userAgent));
}
