# CLAUDE.md – bittensor-labs.com

Dieses Repo ist öffentlich. Keine Schlüssel, nichts Privates, keine internen Inhalte hier ablegen.

## Zu Sitzungsbeginn

- `git fetch` und auf den neuesten Stand von `main` gehen. Nur `main` zählt; alte Branches nicht als aktuellen Stand lesen.
- Zusätzliche interne Arbeitsregeln des Betreibers liegen nicht in diesem öffentlichen Repo. Sie werden mit dem Auftrag mitgegeben und gelten zusätzlich.

## Projekt

- Der KV-Fallback darf `last_updated`, `_timestamp` und `last_issuance_ts` nie auffrischen; diese Felder zeigen immer die echte Datenzeit.
