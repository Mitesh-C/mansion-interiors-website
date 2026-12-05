import { createApp } from '../runtime/app.mjs';

const site = createApp(process.env);
export default site;

export const config = {
  path: ['/', '/ar', '/ar/*', '/gallery', '/gallery/*', '/contact', '/contact/*',
    '/admin', '/admin/*', '/api/*', '/media/*', '/favicon.svg']
};
