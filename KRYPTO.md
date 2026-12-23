# Krypto-Inventar

Stand: 06.12.2026. Gemeint ist jede Stelle, an der dieses Projekt Kryptografie nutzt oder auf sie baut. Es stehen keine Schlüsselwerte und keine Konto-IDs hier, nur Verfahren und Zweck.

Bewertung: AES-256 und SHA-256 gelten als quantenfest genug. RSA, ECDSA, Ed25519 und ECDH (also auch TLS-Schlüsselaustausch mit X25519) gelten nicht als quantenfest.

**Eigene Kryptografie: keine.** Das Projekt implementiert keine Signaturen, keine Verschlüsselung, keine JWTs und keine eigenen Hashes für Sicherheitszwecke (kein MD5, SHA-1, DES oder RC4 gefunden; Suche in `functions/`, `js/`, `.github/`, `scripts/`, Wurzeldateien). Alles Folgende ist Transport (TLS) oder ein Geheimnis in einem Fremddienst.

| Stelle (Datei oder Dienst) | Verfahren | Zweck | quantenfest? | Plan bis 2030 |
|---|---|---|---|---|
| Auslieferung bittensor-labs.com (Cloudflare Pages) | TLS 1.2/1.3 (Cloudflare), Zertifikate RSA oder ECDSA, Schlüsselaustausch ECDH/X25519 | HTTPS für Besucher | nein (Cloudflare nutzt teils schon hybride Post-Quanten-Schlüsselaustausch, Zertifikate noch klassisch) | hängt vom Anbieter ab (Cloudflare); nichts im Repo zu ändern |
| `_headers`: `Strict-Transport-Security` | Transportregel, kein Verfahren | HTTPS erzwingen | nicht anwendbar | keiner |
| `_headers`: CSP `script-src 'sha256-…'` | SHA-256 (Hash des Inline-Skripts) | Inline-Skript erlauben, Integrität | ja (SHA-256) | keiner |
| `functions/api/px/[[path]].js` | TLS zu `data-api.binance.vision`, `api.coingecko.com` | Preisdaten abrufen | nein (TLS beim Anbieter) | hängt vom Anbieter ab |
| `functions/api/live_price.js` | TLS zu `ethereum-rpc.publicnode.com`, `www.ecb.europa.eu` | Ersatzkurs und Euro-Referenzkurs abrufen | nein (TLS beim Anbieter) | hängt vom Anbieter ab |
| `functions/api/*.js` (Lesen/Schreiben im KV) | Cloudflare KV, TLS und Verschlüsselung im Ruhezustand durch Cloudflare | Datenspeicher | nein bzw. unbekannt, Verfahren nicht öffentlich dokumentiert für uns | hängt vom Anbieter ab |
| `functions/api/issuance_history.js`, `network-history.js`, `taostats_history.js` (Header `X-WRITE-TOKEN`, Env `WRITE_TOKEN`) | Geteiltes Geheimnis (zufälliger Token), Vergleich mit `!==` | Schreibzugriff auf die History-Endpunkte schützen | ja (symmetrisch, keine Public-Key-Kryptografie); Token-Länge und Zufälligkeit beim Anlegen nicht im Repo prüfbar | Token mindestens 32 Zeichen zufällig halten; Vergleich langfristig auf konstante Zeit umstellen (Hinweis für den Projekt-Chat, nicht quantenbedingt) |
| `.github/workflows/*` (Secrets `CF_API_TOKEN`, `CF_WORKER_WRITE_TOKEN`) | Cloudflare API-Token als Bearer (Shared Secret) über TLS | KV schreiben, Worker-Endpunkt aufrufen | Token selbst ja; Transport (TLS) nein | hängt vom Anbieter ab |
| `.github/workflows/*` (Secrets `TAOSTATS_API_KEY`, `CMC_API_TOKEN`) | API-Schlüssel (Shared Secret) über TLS | Daten bei taostats.io und CoinMarketCap abrufen | Schlüssel ja; Transport nein | hängt vom Anbieter ab |
| `.github/workflows/*` (`GITHUB_TOKEN`) | Kurzlebiges GitHub-Token (GitHub Actions) | Repo lesen und schreiben im Lauf | Token ja; GitHub-Anbindung nutzt intern OIDC/TLS (klassisch) | hängt vom Anbieter ab (GitHub) |
| `.github/scripts/backup-*-r2.py` (boto3, R2-Zugangsdaten) | AWS Signature V4 (HMAC-SHA-256) über TLS zum S3-kompatiblen R2-Endpunkt | Sicherungen in Cloudflare R2 | Signatur ja (HMAC-SHA-256); Transport nein | hängt vom Anbieter ab (Cloudflare) |
| `.github/scripts/fetch_top_subnets.py`, `fetch_top_validators.py` (`ssl.create_default_context()`) | TLS mit Zertifikatsprüfung (Python `ssl`) | Abrufe von API-Anbietern | nein (TLS) | hängt von Python/OpenSSL und Anbietern ab; Prüfung bleibt an |
| `.github/scripts/*.py` (`urllib`/`requests` zu `api.cloudflare.com`, `api.taostats.io`, `api.coingecko.com`, `pro-api.coinmarketcap.com`, `api.dexscreener.com`, `api.alternative.me`, `api.github.com`) | TLS | Datenabrufe, KV-Schreiben | nein (TLS) | hängt von den Anbietern ab |
| Browser: `connect-src` zu `entrypoint-finney.opentensor.ai`, `api.coingecko.com`, `data-api.binance.vision` | TLS | Live-Daten im Browser | nein (TLS) | hängt von den Anbietern ab |
| Cloudflare Web Analytics (von Cloudflare eingefügt) | TLS | Zusammengefasste Besucherzahlen | nein (TLS) | hängt vom Anbieter ab |
| `index.html`: eingebettete Frames `taotensorlaw.com`, `youtube-nocookie.com` | TLS | Fremdinhalte | nein (TLS) | hängt von den Anbietern ab |
| Git-Commits/Pushes (GitHub) | HTTPS bzw. SSH-Schlüssel des Accounts, Commits nicht signiert (im Repo nicht erkennbar) | Versionsverwaltung | nein (RSA/Ed25519 beim Push) | hängt von GitHub ab |
| `vendor/` (Chart.js, Luxon) | keine Kryptografie | Darstellung | nicht anwendbar | keiner |

## Zusammenfassung

- 17 Stellen aufgeführt (inklusive 2 ohne Kryptografie).
- Nicht quantenfest ist alles, was über TLS läuft (Zertifikate und Schlüsselaustausch klassisch): 9 Stellen rein, dazu 4, bei denen nur der Transport betroffen ist (Secrets/Signatur selbst sind symmetrisch). Das liegt alles beim Anbieter (Cloudflare, GitHub, Datenanbieter); im Repo gibt es dafür nichts zu migrieren.
- Quantenfest genug: SHA-256 in der CSP, die Shared Secrets und der HMAC-SHA-256 der R2-Signatur, jeweils für sich betrachtet.
- Sofort zu beheben: nichts. Kein MD5, SHA-1, DES oder RC4 gefunden.
- Beobachtung am Rand (kein Quantenthema): `WRITE_TOKEN` wird mit `!==` verglichen statt in konstanter Zeit. Das ist eine Änderung an Sicherheitslogik und damit ein Fall für den Projekt-Chat.
