// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  compatibilityDate: '2025-07-15',
  devtools: { enabled: false },
  modules: ['@nuxtjs/tailwindcss'],
  css: ['~/assets/css/main.css'],
  postcss: {
    plugins: {
      'tailwindcss/nesting': false
    }
  },
  runtimeConfig: {
    databaseUrl: process.env.DATABASE_URL || '',
    sessionMaxAgeSeconds: 60 * 60 * 12
  },
  app: {
    pageTransition: { name: 'page', mode: 'out-in' },
    head: {
      meta: [
        { name: 'description', content: 'Студенттер мен оқытушыларға арналған оқу платформасы' },
        { name: 'theme-color', content: '#f5f5f7' }
      ]
    }
  }
})
