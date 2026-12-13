import { NextResponse, type NextRequest } from "next/server";

const ACCESS_COOKIE = "raqami_at";

/**
 * Edge guard: customers need an access cookie for the dashboard, admins for the
 * admin panel. Full role checks happen again on every API route and layout.
 *
 * /login and /register are never redirected from here. A stale or revoked
 * cookie used to bounce the browser between /login and /dashboard forever
 * (ERR_TOO_MANY_REDIRECTS), so the auth pages always render and the dashboard
 * layout decides where a visitor really belongs.
 */
export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const token = request.cookies.get(ACCESS_COOKIE)?.value;

  const isCustomerArea = pathname.startsWith("/dashboard");
  const isAdminArea = pathname.startsWith("/admin");

  if ((isCustomerArea || isAdminArea) && !token) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.searchParams.set("next", pathname);
    return NextResponse.redirect(url);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/dashboard/:path*", "/admin/:path*"],
};
