#!/bin/bash
# Saves a new Anthropic API key in Secret Manager and restarts Cloud Run so it is used.
# Copy the new key first; the script reads it from the clipboard.
set -e
K="$(pbpaste | tr -d '[:space:]')"
case "$K" in
  sk-ant-*) ;;
  *) echo "Kopiera nyckeln först (den börjar med sk-ant-)"; exit 1 ;;
esac
printf "%s" "$K" | gcloud secrets versions add anthropic-key --data-file=- --project creative-variant-studio-pb
gcloud run services update creative-variant-studio --region europe-north1 --project creative-variant-studio-pb --set-secrets=ANTHROPIC_API_KEY=anthropic-key:latest --quiet
echo "Klart. Nyckeln är bytt."
