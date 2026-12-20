/**
 * `npm run set-password -- <username>` — store a password for one account.
 * The password is read from a hidden prompt (asked twice) or, when piped, from the first line of stdin.
 * It is never taken from the command line, where it would end up in shell history and process lists.
 * Setting a password ends every session that user already has, even while the server is running.
 */
import { stdin, stdout, stderr } from 'node:process';
import { normalizeUsername, usernameOf } from '../../frontend/src/config/accounts.js';
import { config } from './config.js';
import { MIN_PASSWORD_LENGTH, setPassword, validatePassword } from './credentials.js';
import { db, initStores } from './store.js';

function hiddenPrompt(question: string): Promise<string> {
  return new Promise((resolve, reject) => {
    stdout.write(question);
    let value = '';
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding('utf8');
    const onData = (chunk: string) => {
      for (const ch of chunk) {
        if (ch === '\r' || ch === '\n') { done(); resolve(value); return; }
        if (ch === '\u0003') { done(); reject(new Error('Cancelled')); return; }
        if (ch === '\u007f' || ch === '\b') value = value.slice(0, -1);
        else if (ch >= ' ') value += ch;
      }
    };
    const done = () => { stdin.off('data', onData); stdin.setRawMode(false); stdin.pause(); stdout.write('\n'); };
    stdin.on('data', onData);
  });
}

async function readPiped(): Promise<string> {
  let all = '';
  for await (const chunk of stdin) all += chunk;
  return all.split(/\r?\n/)[0] ?? '';
}

async function main() {
  const args = process.argv.slice(2);
  if (args.length !== 1 || args[0].startsWith('-')) {
    stderr.write('Usage: npm run set-password -- <username>\nThe password is read from a hidden prompt or stdin, never from the command line.\n');
    process.exit(2);
  }
  initStores();
  const username = normalizeUsername(args[0]);
  const user = db().users.find((u) => usernameOf(u) === username);
  if (!user) { stderr.write(`No account with the username "${username}".\n`); process.exit(1); }
  if (user.status !== 'active') stderr.write(`Note: this account is ${user.status}; it cannot sign in until it is active again.\n`);

  let password: string;
  if (stdin.isTTY) {
    stdout.write(`Setting the password for "${username}" (${user.post}). At least ${MIN_PASSWORD_LENGTH} characters.\n`);
    password = await hiddenPrompt('New password: ');
    const problem = validatePassword(password);
    if (problem) { stderr.write(`${problem}\n`); process.exit(1); }
    if ((await hiddenPrompt('Type it again: ')) !== password) { stderr.write('The two passwords do not match. Nothing was changed.\n'); process.exit(1); }
  } else {
    password = await readPiped();
    const problem = validatePassword(password);
    if (problem) { stderr.write(`${problem}\n`); process.exit(1); }
  }
  await setPassword(username, password);
  stdout.write(`Password set for "${username}" in ${config.dataDir}. Any earlier sessions of this account have ended.\n`);
}

main().catch((e) => { stderr.write(`${(e as Error).message}\n`); process.exit(1); });
