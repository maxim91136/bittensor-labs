#!/usr/bin/env python3
"""Lässt den Lauf rot werden, wenn Cloudflare den Zugang ablehnt (401 oder 403).

Viele Läufe schreiben nur eine Warnung, wenn KV nicht antwortet, und blieben dadurch grün.
Geprüft wird mit einem Lesezugriff; fehlende Schreibrechte allein fallen damit nicht auf.
"""
import os
import sys
import urllib.error
import urllib.request


def status(account, token, namespace, opener=urllib.request.urlopen):
    url = f"https://api.cloudflare.com/client/v4/accounts/{account}/storage/kv/namespaces/{namespace}/values/metrics"
    request = urllib.request.Request(url, headers={"Authorization": f"Bearer {token}"})
    try:
        with opener(request, timeout=30) as response:
            return response.status
    except urllib.error.HTTPError as error:
        return error.code


def main():
    values = [os.getenv(n) for n in ("CF_ACCOUNT_ID", "CF_API_TOKEN", "CF_METRICS_NAMESPACE_ID")]
    if not all(values):
        print("::error::Cloudflare-Zugang fehlt in den Secrets.")
        return 1
    code = status(*values)
    if code in (401, 403):
        print(f"::error::Cloudflare lehnt den Zugang ab (HTTP {code}). CF_API_TOKEN prüfen.")
        return 1
    print(f"Cloudflare-Zugang angenommen (HTTP {code}).")
    return 0


if __name__ == "__main__":
    sys.exit(main())
