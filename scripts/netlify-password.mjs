import { randomBytes, scryptSync } from 'node:crypto';
import { emitKeypressEvents } from 'node:readline';

if (!process.stdin.isTTY) throw new Error('Run this command in an interactive terminal.');
emitKeypressEvents(process.stdin);
process.stdin.setRawMode(true);
let password = '';
process.stdout.write('Enter a fresh Netlify admin password (hidden): ');
process.stdin.on('keypress', (text,key) => {
  if (key.ctrl && key.name === 'c') { process.stdout.write('\n'); process.exit(1); }
  if (key.name === 'backspace') { password=password.slice(0,-1); return; }
  if (key.name !== 'return' && key.name !== 'enter') {
    if (text && !key.ctrl && !key.meta && !/[\x00-\x1f\x7f]/.test(text)) password+=text;
    return;
  }
  process.stdin.setRawMode(false);
  process.stdin.pause();
  process.stdout.write('\n');
  if (password.length<16 || password.length>256) {
    console.error('Use a password between 16 and 256 characters.');
    process.exitCode=1;
    return;
  }
  const salt=randomBytes(16);
  const digest=scryptSync(password,salt,64);
  console.log(salt.toString('hex')+':'+digest.toString('hex'));
});
