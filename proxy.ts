import { NextResponse, type NextRequest } from 'next/server';
import { createSupabaseMiddlewareClient } from '@/lib/supabase-server';

// Reachable without a session.
const publicRoutes = ['/auth'];

const skipPrefixes = ['/_next', '/favicon', '/api'];

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (skipPrefixes.some((prefix) => pathname.startsWith(prefix))) {
    return NextResponse.next();
  }
  if (pathname === '/offline-entry.html') {
    try {
      const supabase = createSupabaseMiddlewareClient(request, NextResponse.next());
      const { data } = await supabase.rpc('release_feature_enabled', { p_feature: 'offline_entry' });
      return data === true ? NextResponse.next() : new NextResponse('Not found', { status: 404 });
    } catch {
      return new NextResponse('Not found', { status: 404 });
    }
  }
  if (pathname.includes('.')) {
    return NextResponse.next();
  }

  const response = NextResponse.next();

  let isAuthenticated = false;
  try {
    const supabase = createSupabaseMiddlewareClient(request, response);
    // getUser() revalidates against the auth server; getSession() only reads
    // the cookie and would accept a forged one.
    const { data } = await supabase.auth.getUser();
    isAuthenticated = !!data.user;
  } catch {
    // Supabase unreachable or unconfigured: fall through as signed out so the
    // user lands on /auth with a readable error rather than a broken page.
  }

  const isPublicRoute = publicRoutes.some(
    (route) => pathname === route || pathname.startsWith(route + '/')
  );

  if (!isAuthenticated && !isPublicRoute) {
    const url = new URL('/auth', request.url);
    if (pathname !== '/') url.searchParams.set('next', pathname);
    const redirectResponse = NextResponse.redirect(url);
    response.cookies.getAll().forEach((c) => redirectResponse.cookies.set(c.name, c.value));
    return redirectResponse;
  }

  if (isAuthenticated && pathname === '/auth' && request.nextUrl.searchParams.get('type') !== 'recovery') {
    const redirectResponse = NextResponse.redirect(new URL('/', request.url));
    response.cookies.getAll().forEach((c) => redirectResponse.cookies.set(c.name, c.value));
    return redirectResponse;
  }

  return response;
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
