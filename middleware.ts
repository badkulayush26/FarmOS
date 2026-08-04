import { NextResponse, type NextRequest } from 'next/server';
import { createSupabaseMiddlewareClient } from '@/lib/supabase-server';

// Routes that DON'T require authentication
const publicRoutes = ['/auth', '/onboarding'];

// Static asset prefixes to skip
const skipPrefixes = ['/_next', '/favicon', '/api'];

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Skip static assets and API routes
  if (skipPrefixes.some((prefix) => pathname.startsWith(prefix))) {
    return NextResponse.next();
  }

  // Skip file extensions (images, fonts, etc.)
  if (pathname.includes('.')) {
    return NextResponse.next();
  }

  const isDemoSession = request.cookies.get('farmos_demo_session')?.value === 'true';

  const response = NextResponse.next();
  let session = null;

  try {
    const supabase = createSupabaseMiddlewareClient(request, response);
    const { data } = await supabase.auth.getSession();
    session = data.session;
  } catch (err) {
    // Supabase auth service down or unconfigured
  }

  const isAuthenticated = !!session || isDemoSession;

  const isPublicRoute = publicRoutes.some(
    (route) => pathname === route || pathname.startsWith(route + '/')
  );

  // Not logged in and trying to access protected route → redirect to /auth
  if (!isAuthenticated && !isPublicRoute) {
    const redirectUrl = new URL('/auth', request.url);
    return NextResponse.redirect(redirectUrl);
  }

  // Logged in and trying to access /auth → redirect to dashboard
  if (isAuthenticated && pathname === '/auth') {
    const redirectUrl = new URL('/', request.url);
    return NextResponse.redirect(redirectUrl);
  }

  return response;
}

export const config = {
  matcher: [
    /*
     * Match all request paths except:
     * - _next/static (static files)
     * - _next/image (image optimization)
     * - favicon.ico (favicon)
     */
    '/((?!_next/static|_next/image|favicon.ico).*)',
  ],
};
