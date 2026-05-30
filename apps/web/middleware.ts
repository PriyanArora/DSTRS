import { NextResponse, type NextRequest } from "next/server";

const SESSION_COOKIE = "dstrs_ops";

/**
 * Lightweight gate: redirect unauthenticated users to /login for dashboard
 * pages. Full signature verification happens in server components/route
 * handlers (Edge middleware cannot use node:crypto).
 */
export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const isProtected =
    pathname === "/" ||
    pathname.startsWith("/dashboard") ||
    pathname.startsWith("/incidents");
  const hasCookie = Boolean(req.cookies.get(SESSION_COOKIE)?.value);
  if (isProtected && !hasCookie) {
    const url = req.nextUrl.clone();
    url.pathname = "/login";
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/", "/dashboard/:path*", "/incidents/:path*"],
};
