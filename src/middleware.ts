import { defineMiddleware } from 'astro:middleware'
import { COOKIE_NAME, validSession } from './server/admin-auth'
import { getAdminConfig } from './server/admin-config'

export const onRequest = defineMiddleware(async (context, next) => {
  const path = context.url.pathname
  if (path === '/comparar-turnos' || path.startsWith('/comparar-turnos/'))
    return context.redirect('/admin/', 302)
  if (path !== '/admin' && !path.startsWith('/admin/')) return next()
  const config = getAdminConfig()
  const isLogin = /^\/admin\/login\/?$/.test(path)
  let response: Response
  if (!config) {
    response = new Response(
      'Acesso administrativo indisponível. Configure ADMIN_PASSWORD, ADMIN_SESSION_SECRET e ADMIN_ORIGIN no servidor.',
      { status: 503 },
    )
  } else if (
    context.request.method !== 'GET' &&
    context.request.method !== 'HEAD' &&
    context.request.headers.get('origin') !== config.origin
  ) {
    response = new Response('Origem da solicitação não autorizada.', { status: 403 })
  } else if (!isLogin && !(await validSession(context.cookies.get(COOKIE_NAME)?.value, config))) {
    response = path.startsWith('/admin/data/')
      ? Response.json({ error: 'Autenticação necessária.' }, { status: 401 })
      : context.redirect(`/admin/login/?next=${encodeURIComponent(path + context.url.search)}`, 302)
  } else {
    response = await next()
  }
  response.headers.set('Cache-Control', 'private, no-store')
  response.headers.set('X-Robots-Tag', 'noindex, nofollow')
  response.headers.set('X-Frame-Options', 'DENY')
  response.headers.set('Referrer-Policy', 'same-origin')
  return response
})
