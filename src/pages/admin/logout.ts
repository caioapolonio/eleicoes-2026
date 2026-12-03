import type { APIRoute } from 'astro'
import { COOKIE_NAME } from '../../server/admin-auth'

export const POST: APIRoute = ({ cookies, redirect }) => {
  cookies.delete(COOKIE_NAME, { path: '/admin' })
  return redirect('/admin/login/', 303)
}
