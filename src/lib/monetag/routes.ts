/** The only document routes permitted to initialize Monetag. */
export function isMonetagAllowedPath(pathname: string): boolean {
  return pathname === "/" || pathname === "/resources" || pathname.startsWith("/blog/");
}
