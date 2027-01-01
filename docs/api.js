// One function for every request. The pages do not know whether the answer
// comes from the demo in this browser or from the shared server.
import { MODE } from './config.js';

async function callServer(name, args) {
  let res;
  try {
    res = await fetch('api/' + name, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(args),
    });
  } catch {
    throw new Error('No connection. Check your internet and try again.');
  }
  const body = await res.json().catch(() => ({ error: 'The website is not answering. Try again soon.' }));
  if (!res.ok) throw Object.assign(new Error(body.error), { status: res.status });
  return body.result;
}

export const isDemo = MODE === 'demo';
const demo = isDemo ? import('./demo.js') : null;
export const api = async (name, args = {}) => (isDemo ? (await demo).call(name, args) : callServer(name, args));
