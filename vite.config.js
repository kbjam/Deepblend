import { defineConfig } from 'vite';
export default defineConfig({
  server: {
    host: '0.0.0.0',
    port: 3000,
    strictPort: true,
    allowedHosts: ['60d134ed95188191ae353fa54ed45d4e--3000--preview.chatgpt.site'],
  },
});
