module.exports = {
  apps: [
    {
      name: 'backend_tokem_qa',
      cwd: './server',
      script: 'index.js',
      env: {
        NODE_ENV: 'development',
        PORT: 8110
      }
    },
    {
      name: 'frontend_tokem_qa',
      cwd: './frontend',
      script: 'node_modules/vite/bin/vite.js',
      args: '--host --port 5290',
      env: {
        NODE_ENV: 'development',
        PORT: 5290,
        VITE_API_PORT: 8110
      }
    }
  ]
};

