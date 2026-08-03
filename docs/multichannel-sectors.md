# Multicanal & secteurs (Zero-PII)

## Simulateur local vs webhook réel

| `CHANNEL_WEBHOOK_URL` | Comportement |
|----------------------|--------------|
| **vide** (défaut) | Simulateur local — statut `SENT`, `provider=local-simulator`. Aucun SMS/e-mail réel. Payload Zero-PII uniquement (UUID + template + `destinationToken`). |
| **URL HTTP** | Dispatch réel — `POST` JSON vers le webhook (`provider=http-webhook`). |

Contrôle aussi : `CHANNEL_DISPATCH_ENABLED=false` → skip total.

Config runtime exposée à l’UI : `GET /api/v1/config/channels` (mode + hint, **sans** exposer l’URL secrète).

## Démo webhook locale

```bat
REM Terminal 1 — récepteur Zero-PII
scripts\demo-channel-webhook.cmd

REM Terminal 2 — pointer le backend
set CHANNEL_WEBHOOK_URL=http://127.0.0.1:9099/webhook
REM puis relancer backend (DEV-HOST / DEV-NODOCKER)
```

Le script `scripts/demo_channel_webhook.py` journalise le JSON reçu (pas de PII attendue).

Alternative : [webhook.site](https://webhook.site) — coller l’URL unique dans `CHANNEL_WEBHOOK_URL`.

## Payload Zero-PII

```json
{
  "channel": "SMS",
  "userUuid": "550e8400-e29b-41d4-a716-446655440000",
  "messageTemplate": "[CIVILITE], vos [SOLDE_POINTS] points…",
  "destinationToken": "[DESTINATION_TOKEN]",
  "trackingId": "…"
}
```

Jamais de téléphone, e-mail ou nom en clair.

## Secteurs & canaux conseillés

Voir l’onglet **Incitations → Règles** (presets par secteur) et les presets serveur
`GET/PUT /api/v1/settings/incentive-presets`.
