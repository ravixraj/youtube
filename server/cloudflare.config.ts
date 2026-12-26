import { bindings, defineConfig } from 'cf/config'

/**
 * Secret-like files were detected but not read or migrated: .env, .env.example. Only `secrets.required` entries are migrated.
 * @see https://developers.cloudflare.com/workers/configuration/secrets/
 */

export default defineConfig({
  worker: {
    name: 'youtube',
    compatibilityDate: '2026-12-01',
    compatibilityFlags: ['nodejs_compat'],
    entrypoint: 'src/index.ts',

    env: {
      // Secrets
      DATABASE_URL: bindings.secret(),
      ACCESS_TOKEN_SECRET: bindings.secret(),
      REFRESH_TOKEN_SECRET: bindings.secret(),

      // Token configuration
      ACCESS_TOKEN_EXPIRY: bindings.text('1h'),
      REFRESH_TOKEN_EXPIRY: bindings.text('1d'),

      // R2 media storage
      MEDIA_BUCKET: bindings.r2({ name: 'youtube-media' }),

      // Frontend
      CLIENT_URL: bindings.text('https://yt.raviraj.xyz/'),
    },
  },
})
