#!/bin/bash
# Creates the team password in Secret Manager, lets Cloud Run read it,
# and deploys the app with sign-in turned on.
set -e
cd "$(dirname "$0")"
P=creative-variant-studio-pb
PW="precis-$(openssl rand -hex 3)"
if gcloud secrets describe app-password --project $P >/dev/null 2>&1; then
  printf "%s" "$PW" | gcloud secrets versions add app-password --data-file=- --project $P
else
  printf "%s" "$PW" | gcloud secrets create app-password --data-file=- --project $P
fi
SA=$(gcloud run services describe creative-variant-studio --region europe-north1 --project $P --format='value(spec.template.spec.serviceAccountName)')
[ -z "$SA" ] && SA="$(gcloud projects describe $P --format='value(projectNumber)')-compute@developer.gserviceaccount.com"
gcloud secrets add-iam-policy-binding app-password --project $P --member="serviceAccount:$SA" --role=roles/secretmanager.secretAccessor --quiet >/dev/null
./deploy.sh
echo
echo "Klart. Teamlösenord: $PW"
