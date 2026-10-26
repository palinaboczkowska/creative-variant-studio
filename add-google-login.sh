#!/bin/bash
# Deploys a SEPARATE copy of the app, creative-variant-studio-google, behind
# Google sign-in (IAP). The original service is not touched.
# Remove the copy with: gcloud run services delete creative-variant-studio-google --region europe-north1 --project creative-variant-studio-pb
set -e
cd "$(dirname "$0")"
P=creative-variant-studio-pb
R=europe-north1
S=creative-variant-studio-google
# The person running the script gets access; add more with gcloud iap web add-iam-policy-binding.
ME=$(gcloud config get-value account 2>/dev/null)
NUM=$(gcloud projects describe $P --format='value(projectNumber)')

gcloud services enable iap.googleapis.com --project $P
gcloud run deploy $S --source . --region $R --project $P \
  --no-allow-unauthenticated --iap \
  --set-secrets=ANTHROPIC_API_KEY=anthropic-key:latest \
  --set-env-vars=TRUST_IAP=1 \
  --memory=1Gi --max-instances=2 --quiet
# Only IAP may call the service; it checks the Google sign-in first.
gcloud run services add-iam-policy-binding $S --region $R --project $P \
  --member="serviceAccount:service-$NUM@gcp-sa-iap.iam.gserviceaccount.com" --role=roles/run.invoker --quiet >/dev/null
# Who may sign in.
gcloud iap web add-iam-policy-binding --project $P --region $R --resource-type=cloud-run --service=$S \
  --member="user:$ME" --role=roles/iap.httpsResourceAccessor --quiet >/dev/null
echo
echo "Klart: $(gcloud run services describe $S --region $R --project $P --format='value(status.url)')"
