#!/bin/bash
# Connects a custom OAuth client to IAP on the Google sign-in copy.
# Reads the newest client_secret*.json in this folder (the file you download
# when you create the OAuth client), passes it to IAP and then deletes it.
set -e
P=creative-variant-studio-pb
R=europe-north1
S=creative-variant-studio-google
F=$(ls -t "$(dirname "$0")"/client_secret*.json 2>/dev/null | head -1)
[ -z "$F" ] && { echo "Hittar ingen OAuth-fil i projektmappen"; exit 1; }
Y=$(mktemp)
trap 'rm -f "$Y"' EXIT
python3 -I - "$F" > "$Y" <<'PY'
import json, sys
c = json.load(open(sys.argv[1]))["web"]
print("access_settings:\n  oauth_settings:\n    client_id: %s\n    client_secret: %s" % (c["client_id"], c["client_secret"]))
PY
gcloud iap settings set "$Y" --project $P --resource-type=cloud-run --region $R --service $S
rm -f "$F"
echo "Klart: $(gcloud run services describe $S --region $R --project $P --format='value(status.url)')"
