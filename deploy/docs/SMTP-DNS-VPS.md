# SMTP na VPS (bez Resend)

## Konfiguracja aplikacji

1. `deploy/stack/.env`:
   - `SMTP_HOST=127.0.0.1`
   - `SMTP_PORT=25`
   - `ADMIN_EMAIL=noreply@twoja-domena.pl`
2. `sudo bash /opt/netpunkt-src/deploy/update-vps.sh`
3. `sudo bash /opt/netpunkt-src/deploy/verify-smtp-outbound-vps.sh`

Opcjonalny test wiadomości:

```bash
SEND_TEST=1 TEST_EMAIL=twoj@adres.pl sudo bash /opt/netpunkt-src/deploy/verify-smtp-outbound-vps.sh
```

## Postfix

```bash
sudo bash /opt/netpunkt-src/deploy/install-postfix-local-mta-vps.sh
postconf inet_interfaces   # powinno być loopback-only
```

Relay hostingu: `postconf -e 'relayhost = [smtp.provider.pl]:587'` + `SMTP_USER` / `SMTP_PASS` w `.env`.

## DNS (dostarczalność)

Dla domeny w `ADMIN_EMAIL` / `CAMPAIGN_FROM_EMAIL`:

| Rekord | Przykład |
|--------|----------|
| **SPF** (TXT na `@`) | `v=spf1 a mx ip4:ADRES_VPS ~all` |
| **DKIM** | Klucz z panelu hostingu lub `opendkim` — selector w TXT `default._domainkey` |
| **DMARC** (opcjonalnie) | `_dmarc` TXT `v=DMARC1; p=none; rua=mailto:postmaster@domena` |

Bez SPF/DKIM większość skrzynek nadal przyjmie mail, ale często trafi do **spam**.

## Weryfikacja end-to-end

- Rejestracja testowego konta → mail **welcome**
- Admin → kampania szkic (1 odbiorca)
- Logi: `journalctl -u postfix -n 50`