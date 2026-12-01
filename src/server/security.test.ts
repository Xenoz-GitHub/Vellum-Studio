import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { sanitizeDocumentData } from './document-guard';
import {
  hashSharePassword,
  issueGuestToken,
  issueShareUnlock,
  verifyGuestToken,
  verifyJwt,
  verifySharePassword,
  verifyShareUnlock,
  type JwksResolver,
} from './auth';
import { generateSmartDesign } from '../core/smart-generator';
import { DESIGN_FORMATS, DESIGN_STYLES } from '../core/design-formats';
import { getSeedDemoPresentations, getSeedTemplates } from '../core/seed-data';
import { stripExternalSvgRefs } from '../core/pptx-adapter';
import { sanitizeSvgContent } from '../services/file-processor';

// ----------------------------------------------------------------------------- Document guard

test('document guard leaves every generated and built-in design unchanged', () => {
  const docs: unknown[] = [];
  for (const format of DESIGN_FORMATS) {
    for (const style of DESIGN_STYLES) {
      docs.push(generateSmartDesign({ prompt: 'Community clean-up drive on May 4 at Rizal Park', format: format.id, style: style.id, seed: 7 }).document);
    }
  }
  for (const tpl of getSeedTemplates()) docs.push(tpl.document);
  for (const deck of getSeedDemoPresentations('test-user')) docs.push(deck.document);
  assert.ok(docs.length > 50);
  for (const doc of docs) assert.deepEqual(sanitizeDocumentData(doc), doc);
});

test('document guard drops markup injected into color and path fields', () => {
  const doc = {
    slides: [
      {
        elements: [
          { type: 'shape', fill: '"/><script>alert(1)</script>', stroke: '#fff', d: 'M0 0 L10 10 Z' },
          { type: 'custom-component', props: { tintColor: 'red" onload="alert(1)', accentColor: 'rgba(1,2,3,0.5)', clipPathD: 'M0 0"/><x' } },
          { type: 'text', content: 'Quotes "stay" in <text>', color: 'url(javascript:alert(1))' },
        ],
      },
    ],
  };
  const clean = sanitizeDocumentData(doc) as typeof doc;
  const [shape, custom, text] = clean.slides[0].elements as any[];
  assert.equal(shape.fill, undefined);
  assert.equal(shape.stroke, '#fff');
  assert.equal(shape.d, 'M0 0 L10 10 Z');
  assert.equal(custom.props.tintColor, undefined);
  assert.equal(custom.props.accentColor, 'rgba(1,2,3,0.5)');
  assert.equal(custom.props.clipPathD, undefined);
  assert.equal(text.content, 'Quotes "stay" in <text>');
  assert.equal(text.color, undefined);
});

test('document guard ignores prototype keys', () => {
  const clean = sanitizeDocumentData(JSON.parse('{"__proto__":{"polluted":true},"a":1}')) as any;
  assert.equal(({} as any).polluted, undefined);
  assert.equal(clean.a, 1);
});

// ----------------------------------------------------------------------------- SVG link stripping

test('PPTX rasterizer keeps only in-document and data-URI links', () => {
  const svg =
    '<svg><image href="file:///etc/passwd"/><image xlink:href=\'C:\\secret.png\'/><use href="#a"/><image href="data:image/png;base64,AAAA"/></svg>';
  const out = stripExternalSvgRefs(svg);
  assert.ok(!out.includes('passwd'));
  assert.ok(!out.includes('secret'));
  assert.ok(out.includes('href="#a"'));
  assert.ok(out.includes('data:image/png;base64,AAAA'));
});

test('uploaded SVGs lose scripts, handlers and external links', () => {
  const dirty =
    '<svg><script>alert(1)</script><scr<script></script>ipt>x</script><a href="javascript:alert(1)"><rect onclick="x()" width="1"/></a><foreignObject><iframe/></foreignObject><use href="#ok"/></svg>';
  const out = sanitizeSvgContent(dirty);
  assert.ok(!/<script/i.test(out));
  assert.ok(!/onclick/i.test(out));
  assert.ok(!/javascript/i.test(out));
  assert.ok(!/foreignObject/i.test(out));
  assert.ok(out.includes('href="#ok"'));
});

// ----------------------------------------------------------------------------- Guest tokens

test('guest tokens verify and cannot be forged', () => {
  const { token, uid } = issueGuestToken();
  assert.equal(verifyGuestToken(token), uid);
  assert.equal(verifyGuestToken(`${uid}.AAAA`), null);
  assert.equal(verifyGuestToken('demo-workspace-user'), null);
  const other = issueGuestToken();
  assert.equal(verifyGuestToken(`${uid}.${other.token.split('.')[1]}`), null);
});

// ----------------------------------------------------------------------------- Share links

test('share passwords use salted hashes and accept legacy hashes', () => {
  const a = hashSharePassword('hunter2');
  const b = hashSharePassword('hunter2');
  assert.notEqual(a, b);
  assert.ok(verifySharePassword('hunter2', a));
  assert.ok(!verifySharePassword('hunter3', a));
  const legacy = crypto.createHash('sha256').update('old-pass').digest('hex');
  assert.ok(verifySharePassword('old-pass', legacy));
  assert.ok(!verifySharePassword('nope', legacy));
});

test('share unlock proofs are bound to one link and expire', () => {
  const unlock = issueShareUnlock('tokenAAAA1111');
  assert.ok(verifyShareUnlock('tokenAAAA1111', unlock));
  assert.ok(!verifyShareUnlock('tokenBBBB2222', unlock));
  assert.ok(!verifyShareUnlock('tokenAAAA1111', undefined));
  assert.ok(!verifyShareUnlock('tokenAAAA1111', issueShareUnlock('tokenAAAA1111', -1000)));
});

// ----------------------------------------------------------------------------- JWT verification

const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
const jwk = { ...publicKey.export({ format: 'jwk' }), kid: 'k1', alg: 'EdDSA' };
const resolver: JwksResolver = async () => [jwk as any];

function signJwt(payload: Record<string, unknown>, header: Record<string, unknown> = { alg: 'EdDSA', kid: 'k1' }, key = privateKey) {
  const h = Buffer.from(JSON.stringify(header)).toString('base64url');
  const p = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.sign(null, Buffer.from(`${h}.${p}`), key).toString('base64url');
  return `${h}.${p}.${sig}`;
}

const now = () => Math.floor(Date.now() / 1000);

test('valid Neon Auth JWTs are accepted', async () => {
  const id = await verifyJwt(signJwt({ sub: 'user-1', email: 'a@b.co', email_verified: true, exp: now() + 600 }), resolver);
  assert.deepEqual(id, { uid: 'user-1', email: 'a@b.co', name: undefined, emailVerified: true });
});

test('forged, unsigned, expired and wrong-key JWTs are rejected', async () => {
  const good = signJwt({ sub: 'user-1', exp: now() + 600 });
  const [h, , s] = good.split('.');
  const forgedPayload = Buffer.from(JSON.stringify({ sub: 'admin', exp: now() + 600 })).toString('base64url');
  assert.equal(await verifyJwt(`${h}.${forgedPayload}.${s}`, resolver), null);

  const none = `${Buffer.from(JSON.stringify({ alg: 'none' })).toString('base64url')}.${forgedPayload}.x`;
  assert.equal(await verifyJwt(none, resolver), null);

  const hs = signJwt({ sub: 'user-1', exp: now() + 600 }, { alg: 'HS256', kid: 'k1' });
  assert.equal(await verifyJwt(hs, resolver), null);

  assert.equal(await verifyJwt(signJwt({ sub: 'user-1', exp: now() - 3600 }), resolver), null);

  const otherKey = crypto.generateKeyPairSync('ed25519').privateKey;
  assert.equal(await verifyJwt(signJwt({ sub: 'user-1', exp: now() + 600 }, undefined, otherKey), resolver), null);

  assert.equal(await verifyJwt(signJwt({ sub: 'user-1', exp: now() + 600, iss: 'https://evil.example' }), resolver), null);
});
