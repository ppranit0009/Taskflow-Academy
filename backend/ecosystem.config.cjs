module.exports = {
  apps: [
    {
      name: 'taskflow-backend-prod',
      script: 'src/server.js',
      instances: 1,
      autorestart: true,
      watch: false,
      max_memory_restart: '512M',
      exp_backoff_restart_delay: 200,
      max_restarts: 15,
      min_uptime: '10s',
      kill_timeout: 5000,
      env: {
        NODE_ENV: 'production',
        APP_ENV: 'production',
        PORT: 5000,
      },
    },
    {
      name: 'taskflow-backend-staging',
      script: 'src/server.js',
      instances: 1,
      autorestart: true,
      watch: false,
      max_memory_restart: '512M',
      exp_backoff_restart_delay: 200,
      env: {
        NODE_ENV: 'production',
        APP_ENV: 'staging',
        PORT: 5001,
      },
    },
  ],
};
