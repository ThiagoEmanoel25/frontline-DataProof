import { describe, expect, it } from 'vitest';
import { authPageUrl, safeAuthReturnTo } from './auth-return';

describe('retorno seguro após autenticação', () => {
  const attemptPath = '/tentativas/6b1e9b3a79856d582e88b923/instrucoes';

  it('preserva apenas as instruções de uma tentativa', () => {
    expect(safeAuthReturnTo(attemptPath)).toBe(attemptPath);
    expect(authPageUrl('entrar', attemptPath)).toContain('returnTo=%2Ftentativas%2F');
    expect(authPageUrl('cadastro', attemptPath)).toContain('returnTo=%2Ftentativas%2F');
  });

  it.each([
    'https://evil.test', '//evil.test', '/\\evil.test', '/trilhas',
    '/tentativas/6b1e9b3a79856d582e88b923/instrucoes?next=https://evil.test',
    '/tentativas/../instrucoes', null,
  ])('descarta destino fora da tentativa: %s', destination => {
    expect(safeAuthReturnTo(destination)).toBeNull();
  });
});
