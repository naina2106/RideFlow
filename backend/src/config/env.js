const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });

module.exports = {
  PORT: Number(process.env.PORT || 5000),
  NODE_ENV: process.env.NODE_ENV || 'development',
  JWT_SECRET: process.env.JWT_SECRET || 'rideflow_dev_secret_change_in_production',
  CLIENT_URL: process.env.CLIENT_URL || 'http://localhost:3000',
  SQLITE_PATH: process.env.SQLITE_PATH
    ? path.resolve(__dirname, '../../', process.env.SQLITE_PATH)
    : path.resolve(__dirname, '../../data/rideflow.db'),
  STRIPE_SECRET_KEY: process.env.STRIPE_SECRET_KEY || '',
  CURRENCY: 'INR',
  CURRENCY_SYMBOL: '₹',
};
