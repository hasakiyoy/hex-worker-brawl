export default {
  base: './',
  server: {
    fs: {
      // Preserve the Vite defaults and keep local operations files out of the dev site.
      deny: [
        '.env',
        '.env.*',
        '*.{crt,pem}',
        '**/.git/**',
        '**/server/admin/**',
        '**/.ops-preview/**',
        '**/*.sqlite*',
      ],
    },
  },
};
