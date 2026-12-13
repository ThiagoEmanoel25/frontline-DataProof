import Link from 'next/link';
import { getSession } from '@/server/session';
import { signOut } from '@/app/auth-actions';
import { authPageUrl } from '@/domain/auth-return';

export async function Header({ returnTo = null }: { returnTo?: string | null }) {
  const s = await getSession();
  return (
    <header className="top">
      <Link href="/" style={{ textDecoration: 'none', color: 'inherit' }}><b>DataProof</b></Link>
      <nav>
        {s ? (<>
          <Link href="/trilhas">Trilhas</Link>
          {s.role === 'admin' && <Link href="/admin">Administração</Link>}
          <span className="muted small">{s.name}</span>
          <form action={signOut}><button className="ghost">Sair</button></form>
        </>) : (<>
          <Link href={authPageUrl('entrar', returnTo)}>Entrar</Link>
          <Link className="btn" href={authPageUrl('cadastro', returnTo)}>Criar conta</Link>
        </>)}
      </nav>
    </header>
  );
}
