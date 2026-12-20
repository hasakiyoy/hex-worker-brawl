export default ({ mode }) => ({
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

  ...(mode === 'profile-test'
    ? {
        build: { outDir: 'dist-profile-test' },
        plugins: [
          {
            name: 'test-login',
            transformIndexHtml: {
              order: 'pre',
              handler: (html) =>
                html.replace(
                  '</head>',
                  '<meta name="profile-test" content="local"><script type="module" src="./src/ui/testLogin.js"></script></head>',
                ),
            },
          },
        ],
      }
    : {}),
});
