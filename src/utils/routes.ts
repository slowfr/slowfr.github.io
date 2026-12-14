export type AppRoute = 'home' | 'quotes'

export function resolveRouteFromLocation(
  pathname: string,
  hash: string,
): AppRoute {
  const cleanPath = pathname.replace(/\/+$/, '') || '/'
  if (cleanPath === '/quotes' || hash === '#/quotes') {
    return 'quotes'
  }
  return 'home'
}

export function buildRouteTarget(
  route: AppRoute,
  hostname: string,
): { url: string; mode: 'path' | 'hash' } {
  const isStaticGhPages = hostname.trim().toLowerCase().endsWith('.github.io')
  if (isStaticGhPages) {
    return {
      url: route === 'quotes' ? '#/quotes' : '#',
      mode: 'hash',
    }
  }
  return {
    url: route === 'quotes' ? '/quotes' : '/',
    mode: 'path',
  }
}
