# Nuvio Addons — Films & Séries VF

Bundle de providers Nuvio, films et séries uniquement (VF / VOSTFR / VO).

**Version : 1.0.0** — 16 providers.

## Providers

1jour1film, Coflix, DuLourd, Flemmix, FlixVision, Frembed, Frenchstream,
MovieBox, Movix, Nakios, Papadustream, Purstream, StreamZo, Voirdrama,
Webflix, Wookafr.

## Utilisation

```sh
npm install
npm run build        # ou npm run build:minify
npm run serve        # manifeste sur http://<IP>:3000/manifest.json
```

Vérifications : `npm run check` (lint runtime + validation du manifeste),
`node test_providers.js [provider …]` (test live sur les builds compilés).

## Structure

```
src/<provider>/   Sources (index.js, extractor.js, http.js, config.js)
src/utils/        Résolveurs partagés
providers/        Bundles compilés — ne pas éditer à la main
scripts/          lint-runtime.js, validate-manifest.js
```

## Notes

- Runtime cible : **QuickJS** (NuvioTV / NuvioMobile), pas Node. Les
  contraintes (pas de `setTimeout` sur TV, corps tronqué à 1 Mo…) sont
  vérifiées par `npm run lint`.
- Chaque `getStreams` tourne dans une instance QuickJS fraîche : pas
  d'état persistant entre deux appels.
- Les providers ne garantissent rien quand la source d'origine est en
  panne ou bloque les datacenters (Cloudflare).
