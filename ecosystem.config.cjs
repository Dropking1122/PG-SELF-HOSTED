module.exports = {
  apps: [
    {
      name: "pg-selfhosted",
      cwd: __dirname,
      script: "node_modules/tsx/dist/cli.mjs",
      args: "src/index.ts",
      env: {
        NODE_ENV: "production",
        PORT: 7150,
      },
      max_memory_restart: "400M",
      autorestart: true,
      restart_delay: 3000,
      exp_backoff_restart_delay: 100,
    },
    {
      name: "pg-shopeepay",
      cwd: require("path").join(__dirname, "Shopee"),
      script: "server.js",
      env: {
        NODE_ENV: "production",
        PORT: 4100,
        SHOPEE_PORT: 4100,
      },
      max_memory_restart: "300M",
      autorestart: true,
      restart_delay: 3000,
      exp_backoff_restart_delay: 100,
    },
  ],
};
