# SMTP na VPS (bez Resend) — SPF, DKIM, DMARC

Domena nadawcy to adres z **`ADMIN_EMAIL`** lub **`CAMPAIGN_FROM_EMAIL`** w `deploy/stack/.env` (np. `noreply@netpunkt.pl` → domena **netpunkt.pl**).

## 1. Konfiguracja aplikacji

```bash
# deploy/stack/.env
SMTP_HOST=127.0.0.1
SMTP_PORT=25
ADMIN_EMAIL=noreply@netpunkt.pl
# opcjonalnie:
# CAMPAIGN_FROM_EMAIL=netpunkt <noreply@netpunkt.pl>

sudo bash /opt/netpunkt-src/deploy/update-vps.sh
sudo bash /opt/netpunkt-src/deploy/verify-smtp-outbound-vps.sh
```

## 2. Postfix (lokalny MTA)

```bash
sudo bash /opt/netpunkt-src/deploy/install-postfix-local-mta-vps.sh
sudo bash /opt/netpunkt-src/deploy/configure-postfix-outbound-domain-vps.sh netpunkt.pl
postconf inet_interfaces   # loopback-only
postconf myhostname smtp_helo_name   # mail.netpunkt.pl (nie localhost / hstgr.cloud)
```

**Relay hostingu** (zamiast bezpośredniej wysyłki z IP VPS): SPF/DKIM często robi **dostawca** — użyj jego instrukcji zamiast OpenDKIM poniżej.

```bash
postconf -e 'relayhost = [smtp.twoj-hosting.pl]:587'
# SMTP_USER / SMTP_PASS w .env
```

## 3. DKIM na VPS (OpenDKIM + Postfix)

```bash
sudo bash /opt/netpunkt-src/deploy/install-opendkim-postfix-vps.sh netpunkt.pl
```

Skrypt wypisze **gotowe wartości** do wklejenia w panel DNS.

### 3a. Ręcznie w panelu DNS (przykład netpunkt.pl)

| Typ | Nazwa / host | Wartość |
|-----|----------------|---------|
| **TXT** | `@` (lub `netpunkt.pl`) | `v=spf1 ip4:TWÓJ_PUBLICZNY_IP_VPS ~all` |
| **TXT** | `default._domainkey` | cała linia `v=DKIM1; k=rsa; p=…` z pliku na serwerze |
| **TXT** | `_dmarc` | `v=DMARC1; p=none; rua=mailto:postmaster@netpunkt.pl` |

Publiczny IP VPS:

```bash
curl -4 https://api.ipify.org
```

Klucz DKIM (jeśli skrypt już poszedł):

```bash
sudo cat /etc/opendkim/keys/netpunkt.pl/default.txt
```

W panelu DNS **nazwa rekordu DKIM** to zwykle `default._domainkey` (bez dopisywania domeny drugi raz — zależy od hostingu: czasem pełna nazwa `default._domainkey.netpunkt.pl`).

### 3b. Weryfikacja DNS

```bash
sudo bash /opt/netpunkt-src/deploy/verify-spf-dkim-dns-vps.sh netpunkt.pl
dig TXT netpunkt.pl +short
dig TXT default._domainkey.netpunkt.pl +short
```

Gmail: otwórz wiadomość → **Pokaż oryginał** → szukaj `spf=pass` i `dkim=pass`.

## 4. Gdy używasz Resend zamiast Postfix

W `.env` ustaw `RESEND_API_KEY` i zweryfikuj domenę w panelu Resend. W DNS domeny:

| Rekord | Wartość (wg dokumentacji Resend) |
|--------|----------------------------------|
| SPF | `v=spf1 include:amazonses.com include:resend.com ~all` (aktualna lista w Resend → Domains) |
| DKIM | TXT z panelu Resend (`resend._domainkey` itd.) |

Postfix/OpenDKIM wtedy **nie są wymagane** do kampanii i digestu sklepu (edge używa API Resend).

## 5. Testy end-to-end

```bash
# env musi być PO sudo (inaczej test się nie uruchomi):
sudo SEND_TEST=1 TEST_EMAIL=twoj@gmail.com bash /opt/netpunkt-src/deploy/verify-smtp-outbound-vps.sh
# albo:
sudo bash /opt/netpunkt-src/deploy/verify-smtp-outbound-vps.sh --test-email twoj@gmail.com
```

- Rejestracja → mail **welcome**
- Digest: `run-shop-weekly-digest-vps.sh`
- Logi Postfix: `journalctl -u postfix -n 50`

## 6. Odbiorcy `@twoja-domena.pl` — deferred w logach

Postfix nasłuchuje tylko na **127.0.0.1** (`loopback-only`). Wiadomości **wysłane** na zewnętrzne skrzynki (Gmail, o2.pl) mają w logu `status=sent`.

Gdy w bazie są konta z e-mailem `kontakt@netpunkt.pl` / `test@netpunkt.pl`, Postfix próbuje dostarczyć je przez **publiczne IP:25** i dostaniesz:

`status=deferred (connect to netpunkt.pl[IP]:25: Connection refused)`

Edge nadal zwróci `emails_sent` (wiadomość przyjęta do kolejki lokalnej). To **nie** oznacza dostawy na skrzynkę `@netpunkt.pl` — nie ma u nas serwera poczty przychodzącej.

- Testy i digest: używaj **zewnętrznych** adresów (np. `p.kamecki@o2.pl`, Gmail).
- Kolejka: `sudo mailq` → podpowiedź: `sudo bash deploy/warn-postfix-mailq-deferred-vps.sh`
- Opcjonalnie wyczyść zawieszone: `sudo postsuper -d ALL deferred`

## 6b. Gmail 550-5.7.26 (SPF/DKIM unauthenticated)

Jeśli w logu jest `SPF [srv….hstgr.cloud]` i `DKIM = did not pass`:

1. `sudo bash deploy/configure-postfix-outbound-domain-vps.sh netpunkt.pl` — HELO `mail.netpunkt.pl`, mapa `root@VPS` → `kontakt@netpunkt.pl`
2. `sudo bash deploy/install-opendkim-postfix-vps.sh netpunkt.pl` (jeśli jeszcze nie)
3. `sudo bash deploy/verify-spf-dkim-dns-vps.sh netpunkt.pl`
4. Test: `verify-smtp-outbound-vps.sh --test-email twoj@gmail.com` (nagłówek `-r` z `.env`)

## 7. Najczęstsze błędy (Gmail → spam)

- Brak **SPF** z `ip4:` Twojego VPS (przy wysyłce bezpośrednio)
- Brak **DKIM** lub zły selector w DNS
- Nadawca `@gmail.com` / inna domena niż w SPF
- `SMTP_PORT=587` zamiast **25** do lokalnego Postfix — patrz PR/fix compose i `.env`