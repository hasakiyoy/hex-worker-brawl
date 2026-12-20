export default ({ mode }) => ({
  base: './',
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
