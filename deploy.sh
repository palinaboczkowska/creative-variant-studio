#!/bin/sh
# Builds the app from the Dockerfile and deploys it to Cloud Run in europe-north1.
# --clear-base-image: the service was first built with buildpacks, which set a
# managed base image. A Dockerfile build brings its own base (node:24-alpine).
# Scaling (min/max instances) is set on the service and kept between deploys.
set -e
cd "$(dirname "$0")"
gcloud run deploy creative-variant-studio \
  --source . \
  --region europe-north1 \
  --allow-unauthenticated \
  --set-secrets=ANTHROPIC_API_KEY=anthropic-key:latest,APP_PASSWORD=app-password:latest \
  --memory=1Gi \
  --clear-base-image \
  --quiet
