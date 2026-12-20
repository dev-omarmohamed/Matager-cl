import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

const RESERVED_SUBDOMAINS = new Set(["www", "app", "api", "admin", "dashboard", "pos", "localhost"]);

/**
 * Global Next.js Middleware
 * 1. Rewrites merchant subdomain requests (`<slug>.matager.eg` / `<slug>.matager.com`)
 *    to `/store/<slug>` for multi-tenant storefront resolution.
 * 2. Applies baseline security headers to all responses.
 */
export function middleware(request: NextRequest) {
  const host = (request.headers.get("host") || "").split(":")[0].toLowerCase();
  const pathname = request.nextUrl.pathname;

  let response: NextResponse;

  const isMatagerSubdomain =
    (host.endsWith(".matager.eg") || host.endsWith(".matager.com")) &&
    host.split(".").length >= 3;

  if (
    isMatagerSubdomain &&
    !pathname.startsWith("/store/") &&
    !pathname.startsWith("/api/") &&
    !pathname.startsWith("/dashboard") &&
    !pathname.startsWith("/studio") &&
    !pathname.startsWith("/cashier") &&
    !pathname.startsWith("/admin") &&
    !pathname.startsWith("/marketplace") &&
    !pathname.startsWith("/wholesaler") &&
    !pathname.startsWith("/scanner")
  ) {
    const slug = host.split(".")[0];
    if (slug && !RESERVED_SUBDOMAINS.has(slug)) {
      const rewriteUrl = request.nextUrl.clone();
      rewriteUrl.pathname = `/store/${slug}${pathname === "/" ? "" : pathname}`;
      response = NextResponse.rewrite(rewriteUrl);
    } else {
      response = NextResponse.next();
    }
  } else {
    response = NextResponse.next();
  }

  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("X-Frame-Options", "SAMEORIGIN");
  response.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  response.headers.set("Permissions-Policy", "camera=(self), microphone=(), geolocation=()");
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
