// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

interface ApiModule {
  GET(): Response
  POST(request: Request): Promise<Response>
}
// Chemin dans une variable : la fonction serveur est du JavaScript, hors du projet TypeScript.
const path = '../../../api/lire.js'
const load = async () => (await import(/* @vite-ignore */ path)) as ApiModule

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4, 5, 6])
let ip = 0
const post = (
  api: ApiModule,
  { body = JPEG, type = 'image/jpeg', origin = 'https://notesnap.test', extra = {} } = {},
) =>
  api.POST(
    new Request('https://notesnap.test/api/lire', {
      method: 'POST',
      headers: { 'content-type': type, origin, 'x-forwarded-for': `10.0.0.${++ip}`, ...extra },
      body: body as BodyInit,
    }),
  )

const reponseIa = (input: unknown) =>
  new Response(JSON.stringify({ content: [{ type: 'tool_use', name: 'bulletin', input }] }), { status: 200 })

describe('fonction serveur /api/lire', () => {
  beforeEach(() => {
    vi.resetModules()
    vi.stubEnv('IA_CLE', '')
    vi.stubEnv('IA_FOURNISSEUR', '')
    vi.stubEnv('IA_MODELE', '')
    vi.stubEnv('IA_LIMITE_HEURE', '')
    vi.stubEnv('IA_LIMITE_JOUR', '')
  })
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
  })

  it('sans clé : indisponible, et aucune image n’est traitée', async () => {
    const api = await load()
    expect(await api.GET().json()).toEqual({ disponible: false })
    const fetchMock = vi.fn<typeof fetch>()
    vi.stubGlobal('fetch', fetchMock)
    const response = await post(api)
    expect(response.status).toBe(503)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('avec une clé : disponible, appelle le fournisseur et nettoie la réponse', async () => {
    vi.stubEnv('IA_CLE', 'cle-secrete')
    const api = await load()
    expect(await api.GET().json()).toEqual({ disponible: true })

    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      reponseIa({
        eleve: 'Marie Ngono',
        periode: 'mars',
        bareme: 20,
        matieres: [{ nom: 'Maths', note: 16.5, coefficient: 4, lu: 'Maths 16,5 4' }, { nom: '', note: 3 }, { nom: 'Bio', note: 'x' }],
        secret: 'ne doit pas sortir',
      }),
    )
    vi.stubGlobal('fetch', fetchMock)
    const response = await post(api)

    expect(response.status).toBe(200)
    const body = await response.json()
    expect(body).toEqual({
      eleve: 'Marie Ngono',
      periode: null,
      bareme: 20,
      moyenne: null,
      matieres: [
        { nom: 'Maths', note: 16.5, bareme: null, coefficient: 4, lu: 'Maths 16,5 4' },
        { nom: 'Bio', note: null, bareme: null, coefficient: null, lu: '' },
      ],
    })
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(url).toBe('https://api.anthropic.com/v1/messages')
    expect((init.headers as Record<string, string>)['x-api-key']).toBe('cle-secrete')
    expect(JSON.stringify(body)).not.toContain('cle-secrete')
  })

  it('refuse un autre site, un mauvais format, une image qui n’en est pas une et une image trop lourde', async () => {
    vi.stubEnv('IA_CLE', 'k')
    const api = await load()
    const fetchMock = vi.fn<typeof fetch>()
    vi.stubGlobal('fetch', fetchMock)
    expect((await post(api, { origin: 'https://autre-site.test' })).status).toBe(403)
    expect((await post(api, { type: 'text/plain' })).status).toBe(415)
    expect((await post(api, { type: 'image/png' })).status).toBe(415) // octets JPEG annoncés en PNG
    expect((await post(api, { extra: { 'content-length': '9999999' } })).status).toBe(413)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('limite le nombre de lectures par adresse IP', async () => {
    vi.stubEnv('IA_CLE', 'k')
    vi.stubEnv('IA_LIMITE_HEURE', '2')
    const api = await load()
    vi.stubGlobal('fetch', vi.fn<typeof fetch>().mockImplementation(() => Promise.resolve(reponseIa({ matieres: [] }))))
    const same = { extra: { 'x-forwarded-for': '203.0.113.9' } }
    expect((await post(api, same)).status).toBe(200)
    expect((await post(api, same)).status).toBe(200)
    expect((await post(api, same)).status).toBe(429)
  })

  it('une panne du fournisseur ne fuit aucun détail', async () => {
    vi.stubEnv('IA_CLE', 'cle-secrete')
    const api = await load()
    vi.stubGlobal('fetch', vi.fn<typeof fetch>().mockResolvedValue(new Response('{"error":"cle-secrete invalide"}', { status: 401 })))
    const response = await post(api)
    expect(response.status).toBe(502)
    expect(await response.text()).not.toContain('cle-secrete')
  })
})
