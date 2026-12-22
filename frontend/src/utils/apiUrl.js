const host = window.location.hostname;
const isRailway = host.includes('railway.app');
const isLocalNet =
  host === 'localhost' ||
  host === '127.0.0.1' ||
  host.startsWith('192.168.') ||
  host.startsWith('10.') ||
  host.endsWith('.local');

const apiPort = import.meta.env.VITE_API_PORT || '8000';

export const SERVER_URL = import.meta.env.VITE_API_URL
  ? import.meta.env.VITE_API_URL
  : isRailway
  ? 'https://considerate-charm-production-d8f6.up.railway.app/api'
  : isLocalNet
  ? `http://${host}:${apiPort}/api`
  : 'https://considerate-charm-production-d8f6.up.railway.app/api';
