# CLAUDE.md – bittensor-labs.com

Dieses Repo ist öffentlich. Keine Schlüssel, nichts Privates, keine internen Inhalte hier ablegen.

## Zu Sitzungsbeginn

- `git fetch` und auf den neuesten Stand von `main` gehen. Nur `main` zählt; alte Branches nicht als aktuellen Stand lesen.
- Die internen Arbeitsregeln dieses Projekts stehen im privaten Repo `maxim91136/dreierlabs` unter `post/projekte/bittensor-labs.md`. Vor jeder Änderung lesen; sie gelten zusätzlich.

## Projekt

- Der KV-Fallback darf `last_updated`, `_timestamp` und `last_issuance_ts` nie auffrischen; diese Felder zeigen immer die echte Datenzeit.
