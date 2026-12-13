import { getSession } from '@/server/session';
import { createSebHandoff, isAttemptId } from '@/server/seb-handoff';
import { sebLaunchUrl } from '@/domain/exam-browser';
import { publicOrigin } from '@/server/public-url';

export const dynamic = 'force-dynamic';

/** Formulário da página de instruções: o SEB recebe só um bilhete temporário, não o cookie. */
export async function POST(request: Request) {
  const origin = publicOrigin(request.headers, request.url);
  if (request.headers.get('origin') !== origin) return new Response('Origem inválida.', { status: 403 });
  const session = await getSession();
  if (!session) return new Response('Entre na sua conta antes de abrir o SEB.', { status: 401 });
  const form = await request.formData();
  const attemptId = form.get('attemptId');
  if (typeof attemptId !== 'string' || !isAttemptId(attemptId)) return new Response('Tentativa inválida.', { status: 400 });
  const token = await createSebHandoff(session, attemptId);
  if (!token) return new Response('A tentativa não está aberta para esta conta.', { status: 403 });

  const location = `${sebLaunchUrl(origin, attemptId)}&handoff=${token}`;
  return new Response(null, {
    status: 303,
    headers: { location, 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' },
  });
}
