import { NextResponse, type NextRequest } from 'next/server';
import { jwtVerify } from 'jose';

const SESSION_COOKIE = 'straps_session';

// Public API routes: login/logout, registration and password-reset flows
const PUBLIC_API = [
  '/api/login',
  '/api/logout',
  '/api/register/init',
  '/api/register/verify',
  '/api/auth/forgot',
  '/api/auth/verify',
  '/api/auth/reset',
  '/api/recap/session', // TEMPORARY: the landing-page demo posts here without a login
];

// Which roles may open which page trees
const PAGE_RULES: { prefix: string; roles: string[] }[] = [
  { prefix: '/admin', roles: ['ADMIN'] },
  { prefix: '/coach', roles: ['COACH'] },
  { prefix: '/client', roles: ['CLIENT', 'COACH', 'ADMIN'] }, // any logged-in user
];

// Where each role lands when it opens a page it isn't allowed on
const HOME: Record<string, string> = {
  ADMIN: '/admin/dashboard',
  COACH: '/coach/dashboard',
  CLIENT: '/client',
};

async function getSession(req: NextRequest): Promise<{ id: string; role: string } | null> {
  const token = req.cookies.get(SESSION_COOKIE)?.value;
  const secret = process.env.JWT_SECRET;
  if (!token || !secret) return null;
  try {
    const { payload } = await jwtVerify(token, new TextEncoder().encode(secret), {
      algorithms: ['HS256'],
    });
    if (payload.typ !== 'session' || !payload.sub) return null;
    return { id: String(payload.sub), role: String(payload.role) };
  } catch {
    return null; // bad signature, expired, malformed
  }
}

const matches = (pathname: string, prefix: string) =>
  pathname === prefix || pathname.startsWith(prefix + '/');

export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;

  // ---- API: deny by default ----
  if (pathname.startsWith('/api/')) {
    if (PUBLIC_API.includes(pathname)) return NextResponse.next();

    // Signature and expiry are checked here. requireRole() in each route
    // still checks the role and suspended status against the database.
    if (!(await getSession(req))) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }
    return NextResponse.next();
  }

  // ---- Pages ----
  const rule = PAGE_RULES.find((r) => matches(pathname, r.prefix));
  if (!rule) return NextResponse.next();

  const session = await getSession(req);
  if (!session) {
    return NextResponse.redirect(new URL('/', req.url)); // landing / login screen
  }
  if (!rule.roles.includes(session.role)) {
    return NextResponse.redirect(new URL(HOME[session.role] || '/', req.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: ['/api/:path*', '/admin/:path*', '/coach/:path*', '/client/:path*'],
};