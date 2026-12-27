// 휴대폰에 CA "공개" 인증서를 전달하는 단일 경로. 다른 파일은 읽지 않고, 앱 접속 키와 다른 키를 쓴다.
// 평문 HTTP 이므로 설치 전에 휴대폰에서 SHA-256 지문을 PC 콘솔과 대조해야 한다(README).
import crypto from 'node:crypto';
import http from 'node:http';
import net from 'node:net';

export function serveCa({ host, port, cidr, ca }) {
  const [network, bits] = cidr.split('/');
  const peers = new net.BlockList();
  peers.addSubnet(network, Number(bits), 'ipv4');
  const key = crypto.randomBytes(16).toString('hex');
  const path = `/soridraw-local-ca.crt?ca_key=${key}`;
  const server = http.createServer((req, res) => {
    const address = (req.socket.remoteAddress || '').replace(/^::ffff:/, '');
    if (!net.isIPv4(address) || !peers.check(address, 'ipv4') || req.headers.host !== `${host}:${port}` || req.method !== 'GET' || req.url !== path) {
      res.writeHead(403, { 'Cache-Control': 'no-store' });
      return res.end();
    }
    res.writeHead(200, { 'Content-Type': 'application/x-x509-ca-cert', 'Content-Disposition': 'attachment; filename="soridraw-local-ca.crt"', 'Cache-Control': 'no-store' });
    return res.end(ca);
  });
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, host, () => resolve(`http://${host}:${port}${path}`));
  });
}
