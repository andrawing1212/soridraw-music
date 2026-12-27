// HTTPS(LAN 전용) 인증서 읽기. 인증서·개인키는 저장소 밖에만 둔다. 조건이 하나라도 어긋나면 실행하지 않는다.
import { X509Certificate, createPrivateKey } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export function readHttpsFiles(dir, { root, address }) {
  const real = fs.realpathSync(dir);
  const relative = path.relative(fs.realpathSync(root), real);
  if (!relative || (!relative.startsWith('..') && !path.isAbsolute(relative))) throw new Error('[LOCAL] 인증서 폴더는 저장소 밖이어야 합니다.');
  const [cert, key, ca] = ['server.pem', 'server.key', 'ca.pem'].map((name) => fs.readFileSync(path.join(real, name), 'utf8'));
  // ca.pem 은 휴대폰에 내려주므로 공개 인증서 한 장이 아니면 거부한다.
  if (!/^\s*-----BEGIN CERTIFICATE-----[A-Za-z0-9+/=\s]+-----END CERTIFICATE-----\s*$/.test(ca)) throw new Error('[LOCAL] ca.pem 은 공개 인증서 한 장만 있어야 합니다.');
  const server = new X509Certificate(cert);
  const issuer = new X509Certificate(ca);
  if (!server.checkIP(address)) throw new Error('[LOCAL] 서버 인증서에 이 LAN 주소가 없습니다. 인증서를 다시 만드세요.');
  if (!server.verify(issuer.publicKey) || !server.checkPrivateKey(createPrivateKey(key))) throw new Error('[LOCAL] server.pem·server.key·ca.pem 이 서로 맞지 않습니다.');
  return { cert, key, ca, fingerprint: issuer.fingerprint256 };
}
