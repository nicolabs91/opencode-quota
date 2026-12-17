# OpenCode Quota

Vaste balk voor OpenCode 2.6.1. OpenAI en Claude staan naast elkaar, met het
**resterende** percentage voor vijf uur en de week. Tik voor lokale resettijden
en handmatig vernieuwen. Groen: meer dan 25%, oranje: 11–25%, rood: 10% of minder.
`~` markeert oude gegevens, `—` een onbekende waarde. Een verlopen aanmelding
moet je bij de provider herstellen.

## Desktop

Voeg in `~/.config/opencode/opencode.json` beide items toe aan `plugins`:

```json
{
  "plugins": ["@slkiser/opencode-quota@6.3.0", "/absoluut/pad/opencode-quota"]
}
```

De eerste plugin levert de cijfers via `slkiser.opencode-quota/refresh`.
De tweede gebruikt de experimentele `window.bottom`-slot van de desktopapp.
Installeer beide op de eigen server van die app. De balk vraagt elke minuut
een snapshot op; de providercontrole volgt de cache van de gegevensbron.

## Web

De webclient laadt de desktopweergave niet automatisch. `python3 web/serve.py`
levert op `127.0.0.1:4197` alleen de bootmodule van de lokale OpenCode-server
op poort 4096 met `web/bar.js` toegevoegd. Routeer uitsluitend `/boot.js` via
dezelfde HTTPS-host naar die dienst. Bijvoorbeeld met Tailscale Serve:

```bash
tailscale serve --bg --set-path=/boot.js http://127.0.0.1:4197
```

De balk gebruikt de bestaande browsersessie voor dezelfde server. De adapter
ontvangt geen providergegevens. De koppeling gebruikt interne functies van
de webclient; controleer deze na een upgrade. Verwijder eerst de route voordat
je de adapter stopt:

```bash
tailscale serve --https=443 --set-path=/boot.js off
```
