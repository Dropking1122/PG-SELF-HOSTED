module.exports = {
  apps: [
    {
      name: "revd-payment-gateway",
      cwd: __dirname,
      script: "node_modules/tsx/dist/cli.mjs",
      args: "src/index.ts",
      env: {
        NODE_ENV: "production",
        PORT: 7000,
      },
      max_memory_restart: "400M",
      autorestart: true,
      restart_delay: 3000,
      exp_backoff_restart_delay: 100,
    },
    {
      name: "shopeepay-gateway",
      cwd: require("path").join(__dirname, "Shopee"),
      script: "server.js",
      env: {
        NODE_ENV: "production",
        PORT: 4000,
        SHOPEE_PORT: 4000,
      },
      max_memory_restart: "300M",
      autorestart: true,
      restart_delay: 3000,
      exp_backoff_restart_delay: 100,
    },
  ],
};
