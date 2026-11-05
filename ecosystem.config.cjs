module.exports = {
  apps: [
    {
      name: 'backend',
      cwd: './server',
      script: 'index.js',
      env: {
        NODE_ENV: 'development',
        PORT: 8000
      }
    },
    {
      name: 'frontend',
      cwd: './frontend',
      script: 'node_modules/vite/bin/vite.js',
      args: '--host',
      env: {
        NODE_ENV: 'development'
      }
    }
  ]
};

