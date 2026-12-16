#!/usr/bin/env bash
# Testni ključi za wallet-test.mjs (niso pravi, ne podpisujejo pravih kartic). Zaženi iz korena projekta, nato zaženi `npm run dev`.
# Po preizkusu izbriši .env.development.local, sicer lokalna različica kliče lažna strežnika.
set -e; export MSYS_NO_PATHCONV=1
K=scripts/dev/e2e/keys; mkdir -p "$K"; b() { base64 -w0 "$K/$1"; }
openssl genrsa -out "$K/google.pem" 2048; openssl rsa -in "$K/google.pem" -pubout -out "$K/google.pub"
openssl req -x509 -newkey rsa:2048 -nodes -keyout "$K/ca.key" -out "$K/ca.pem" -days 30 -subj "/CN=Test WWDR/O=Test"
openssl req -newkey rsa:2048 -nodes -keyout "$K/pass.key" -out "$K/pass.csr" -subj "/UID=pass.app.loyavi.test/CN=Pass Type ID: pass.app.loyavi.test/OU=TESTTEAM01/O=Test"
openssl x509 -req -in "$K/pass.csr" -CA "$K/ca.pem" -CAkey "$K/ca.key" -CAcreateserial -out "$K/pass.pem" -days 30
cat > .env.development.local <<ENV
GOOGLE_WALLET_ISSUER_ID=3388000000000000001
GOOGLE_WALLET_SA_EMAIL=test@loyavi-test.iam.gserviceaccount.com
GOOGLE_WALLET_SA_KEY=$(b google.pem)
GOOGLE_WALLET_API_BASE=http://127.0.0.1:4010/v1
GOOGLE_WALLET_TOKEN_URL=http://127.0.0.1:4010/token
APPLE_PASS_TYPE_ID=pass.app.loyavi.test
APPLE_TEAM_ID=TESTTEAM01
APPLE_PASS_CERT=$(b pass.pem)
APPLE_PASS_KEY=$(b pass.key)
APPLE_WWDR_CERT=$(b ca.pem)
APPLE_PUSH_HOST=http://127.0.0.1:4011
ENV
echo "Pripravljeno. Zdaj: npm run dev, nato node scripts/dev/e2e/wallet-test.mjs"
