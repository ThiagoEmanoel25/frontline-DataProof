import { NextResponse } from 'next/server';
import { buildSebConfig } from '@/domain/seb-config';
import { env } from '@/server/env';
import { publicOrigin } from '@/server/public-url';
import { isHandoffToken } from '@/server/seb-handoff';

export const dynamic = 'force-dynamic';

/**
 * Arquivo `.seb` dinâmico do Plano B para o domínio da requisição,
 * alinhado à blacklist de 73 processos proibidos da E5 e `quitURL = {origem}/sair-prova`.
 */
export function GET(request: Request) {
  const requestUrl = new URL(request.url);
  const attemptId = requestUrl.searchParams.get('attemptId');
  const handoff = requestUrl.searchParams.get('handoff');
  if (attemptId !== null && !/^[a-f0-9]{24}$/i.test(attemptId)) {
    return new NextResponse('Identificador de tentativa inválido.', { status: 400 });
  }
  if (handoff !== null && (!attemptId || !isHandoffToken(handoff))) {
    return new NextResponse('Bilhete de acesso inválido.', { status: 400 });
  }
  const origin = publicOrigin(request.headers, request.url);
  const siteUrl = handoff
    ? `${origin}/seb/claim?attemptId=${attemptId}&handoff=${handoff}`
    : attemptId ? `${origin}/tentativas/${attemptId}/instrucoes` : origin;
  const { SEB_QUIT_PASSWORD, SEB_EXAM_KEY_SALT } = env();
  const plist = buildSebConfig({
    siteUrl,
    macMediaCapture: true,
    quitPassword: SEB_QUIT_PASSWORD,
    examKeySaltBase64: SEB_EXAM_KEY_SALT,
  });

  return new NextResponse(plist, {
    headers: {
      'content-type': 'application/seb',
      'content-disposition': 'attachment; filename="dataproof.seb"',
      'cache-control': 'no-store',
      'referrer-policy': 'no-referrer',
    },
  });
}
