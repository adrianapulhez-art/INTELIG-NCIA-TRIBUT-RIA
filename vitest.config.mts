import { defineConfig } from 'vitest/config'
import path from 'path'
import react from '@vitejs/plugin-react'
// @ts-expect-error - uidPlugin is a custom plugin
import uidPlugin from './vite-plugin-react-uid'

/**
 * Config do Vitest para a suíte de testes do projeto (npm run test).
 * Espelha os aliases do vite.config.ts para que os testes resolvam '@/...'
 * Tipos do vitest (describe/it/expect) entram via "types" no tsconfig.app.json.
 */
export default defineConfig({
  test: {
    include: ['src/**/*.test.ts'],
    environment: 'node',
    reporters: 'default',
  },
  resolve: {
    alias: [
      {
        find: '@',
        replacement: path.resolve(__dirname, './src'),
      },
      {
        find: /zod\/v4\/core/,
        replacement: path.resolve(__dirname, 'node_modules', 'zod', 'v4', 'core'),
      },
    ],
  },
  plugins: [uidPlugin(), react()],
})
