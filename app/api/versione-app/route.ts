// Nessun dato di sessione. La versione è la stessa pubblicata nella pagina.
export const dynamic = 'force-static'
export function GET() {
  return Response.json({ versione: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 12) || 'locale' })
}
