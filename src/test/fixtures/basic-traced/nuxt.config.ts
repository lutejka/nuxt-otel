import MyModule from '../../../module'

export default defineNuxtConfig({
  modules: [MyModule],
  nuxtOtel: {
    instrument: false,
  },
  tracingChannel: true,
})
