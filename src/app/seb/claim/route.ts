import { NextResponse } from 'next/server';
import { consumeSebHandoff } from '@/server/seb-handoff';
import { startSession } from '@/server/session';
import { publicOrigin } from '@/server/public-url';

export const dynamic = 'force-dynamic';

/** Primeiro acesso no SEB com cookies limpos. O bilhete desaparece após este GET. */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const attemptId = url.searchParams.get('attemptId') ?? '';
  const token = url.searchParams.get('handoff') ?? '';
  const session = await consumeSebHandoff(attemptId, token);
  if (!session) return new Response('Acesso expirado ou já utilizado. Abra a prova novamente pelo site.', {
    status: 403, headers: { 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' },
  });
  await startSession({ ...session, examAttemptId: attemptId });
  const origin = publicOrigin(request.headers, request.url);
  return NextResponse.redirect(new URL(`/tentativas/${attemptId}/desafio`, origin), {
    status: 303,
    headers: { 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' },
  });
}
