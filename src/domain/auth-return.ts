/** O retorno após autenticação fica restrito às instruções de uma tentativa. */
export function safeAuthReturnTo(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  return /^\/tentativas\/[a-f0-9]{24}\/instrucoes$/i.test(value) ? value : null;
}

export function authPageUrl(page: 'entrar' | 'cadastro', returnTo: string | null): string {
  return returnTo ? `/${page}?returnTo=${encodeURIComponent(returnTo)}` : `/${page}`;
}
