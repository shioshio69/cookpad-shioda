import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // ⬇️ GitHub Pagesのリポジトリ名に合わせて変更してください
  // 例: リポジトリが "recipe-finder" なら '/recipe-finder/'
  // ユーザーサイト (username.github.io) の場合は '/' でOK
  base: '/cookpad-shioda/',
})
