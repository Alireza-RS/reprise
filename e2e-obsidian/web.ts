// Other sites, as an Obsidian in a test has them. Whatever address it asks
// for, the question comes to one server on this computer, so that no test
// reaches a real site and every question can be looked at. The certificate it
// shows is made here for the occasion, and the Obsidian under test is told to
// be content with it.
//
// None of its answers says that a web page may read it, which is what many
// real sites leave out. Obsidian reads them for its plugins all the same.

import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer, type Server } from 'node:https';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Answer, Question } from '../e2e/web';

function certificate(): { key: Buffer; cert: Buffer } {
  const folder = mkdtempSync(join(tmpdir(), 'reprise-certificate-'));
  const [key, cert] = [join(folder, 'key.pem'), join(folder, 'cert.pem')];
  const made = '-x509 -newkey ec -pkeyopt ec_paramgen_curve:prime256v1 -nodes -days 2';
  execFileSync(
    'openssl',
    ['req', ...made.split(' '), '-subj', '/CN=localhost', '-keyout', key, '-out', cert],
    { stdio: 'ignore' },
  );
  const read = { key: readFileSync(key), cert: readFileSync(cert) };
  rmSync(folder, { recursive: true });
  return read;
}

/** What Obsidian asks of its own accord: for a newer one, its list of plugins, and words to check spelling with. */
const OBSIDIANS = [
  /^(\w+\.)*obsidian\.md\//,
  /^(raw\.githubusercontent\.com|github\.com|api\.github\.com\/repos)\/obsidianmd\//,
  /^[\w.]+\.gvt1\.com\//,
];
const isObsidians = (url: string) =>
  OBSIDIANS.some((site) => site.test(url.replace('https://', '')));

export class Web {
  /** What is answered, until a test says something else: that there is no such thing. */
  answer: (url: string, question: Question) => Answer = () => 404;
  /** How whoever asks the plugin's questions calls itself. */
  readonly names = new Set<string>();
  private readonly all: string[] = [];
  private server: Server | null = null;

  /** The addresses that the plugin has asked, as they came. */
  get asked(): string[] {
    return this.all.filter((url) => !isObsidians(url));
  }

  async open(): Promise<void> {
    if (this.server) return;
    this.server = createServer(certificate(), async (request, response) => {
      const url = decodeURIComponent(`https://${request.headers.host}${request.url}`);
      this.all.push(url);
      if (!isObsidians(url)) this.names.add(request.headers['user-agent'] ?? '');
      let body = '';
      for await (const part of request) body += String(part);
      const question = {
        method: request.method ?? '',
        headers: request.headers as Question['headers'],
        body,
      };
      const it = isObsidians(url) ? 404 : this.answer(url, question);
      if (it === 'silence') return void request.socket.destroy();
      response.statusCode = typeof it === 'number' ? it : 200;
      response.end(typeof it === 'number' || it === 'not for web pages' ? '' : it);
    });
    await new Promise<void>((resolve) => this.server!.listen(0, '127.0.0.1', resolve));
  }

  /** What a program built on Chrome has to be started with to be sent here. */
  get arguments(): string[] {
    const { port } = this.server!.address() as AddressInfo;
    return [
      `--host-resolver-rules=MAP * 127.0.0.1:${port}, EXCLUDE localhost`,
      '--ignore-certificate-errors',
      '--no-proxy-server',
    ];
  }

  close(): void {
    this.server?.closeAllConnections();
    this.server?.close();
    this.server = null;
  }
}
