module.exports = {
  apps: [
    {
      name: 'tokem_qa_backend',
      cwd: './server',
      script: 'index.js',
      env: {
        NODE_ENV: 'development',
        PORT: 8010
      }
    },
    {
      name: 'tokem_qa_frontend',
      cwd: './frontend',
      script: 'node_modules/vite/bin/vite.js',
      args: '--host --port 5190',
      env: {
        NODE_ENV: 'development',
        PORT: 5190,
        VITE_API_PORT: 8010
      }
    }
  ]
};
