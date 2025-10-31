import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react({
      babel: {
        plugins: [['babel-plugin-react-compiler']],
      },
    }),
  ],
  server: {
    proxy: {
      // Proxy all API routes to backend
      '/api': {
        target: 'http://localhost:8009',
        changeOrigin: true,
        secure: false,
        rewrite: (path) => path.replace(/^\/api/, ''),
      },
      // Specific routes
      '/cv': {
        target: 'http://localhost:8009',
        changeOrigin: true,
        secure: false,
      },
      '/upload_notes': {
        target: 'http://localhost:8009',
        changeOrigin: true,
        secure: false,
      },
      '/list_question_banks': {
        target: 'http://localhost:8009',
        changeOrigin: true,
        secure: false,
      },
      '/get_question_bank': {
        target: 'http://localhost:8009',
        changeOrigin: true,
        secure: false,
      },
      '/score_answer': {
        target: 'http://localhost:8009',
        changeOrigin: true,
        secure: false,
      },
      '/log_student_answer': {
        target: 'http://localhost:8009',
        changeOrigin: true,
        secure: false,
      },
      '/save_session': {
        target: 'http://localhost:8009',
        changeOrigin: true,
        secure: false,
      },
      '/get_student': {
        target: 'http://localhost:8009',
        changeOrigin: true,
        secure: false,
      },
      '/list_students': {
        target: 'http://localhost:8009',
        changeOrigin: true,
        secure: false,
      },
      '/question_banks': {
        target: 'http://localhost:8009',
        changeOrigin: true,
        secure: false,
      },
      '/admin': {
        target: 'http://localhost:8009',
        changeOrigin: true,
        secure: false,
      },
      '/snapshots': {
        target: 'http://localhost:8009',
        changeOrigin: true,
        secure: false,
      },
    },
  },
})
