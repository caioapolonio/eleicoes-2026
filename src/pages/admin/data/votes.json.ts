import type { APIRoute } from 'astro'
import votes from '../../../../data/admin/votes.json'

export const GET: APIRoute = () => Response.json(votes)
