import { getSecret } from 'astro:env/server'
import { adminConfig } from './admin-auth'

export const getAdminConfig = () =>
  adminConfig({
    ADMIN_PASSWORD: getSecret('ADMIN_PASSWORD'),
    ADMIN_SESSION_SECRET: getSecret('ADMIN_SESSION_SECRET'),
    ADMIN_ORIGIN: getSecret('ADMIN_ORIGIN'),
  })
