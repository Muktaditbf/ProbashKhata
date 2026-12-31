# syntax=docker/dockerfile:1
FROM node:22-bookworm-slim AS ui
WORKDIR /app/frontend
COPY frontend/package*.json ./
RUN npm ci
COPY frontend/index.html frontend/tsconfig.json frontend/vite.config.ts ./
COPY frontend/src ./src
COPY shared/sample.json /app/shared/
RUN npm run build

FROM python:3.12-slim-bookworm AS app
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PK_ENV=production PK_OCR_LANGS=eng+ben
RUN apt-get update && apt-get install -y --no-install-recommends tesseract-ocr tesseract-ocr-ben tesseract-ocr-eng \
    && rm -rf /var/lib/apt/lists/* && useradd -m -u 10001 app
WORKDIR /app
COPY backend/requirements.lock backend/requirements-postgres.txt /app/backend/
RUN pip install --no-cache-dir -r backend/requirements-postgres.txt && pip check
# ADD would give a folder it creates mode 644 too, and the app could not open it.
RUN mkdir /app/.tessdata
ADD --chmod=644 --checksum=sha256:1cd0129288d1f74f6661c35e638e487bd146a66bb732ecd9e011e48dcb0df623 https://raw.githubusercontent.com/tesseract-ocr/tessdata_best/main/ben.traineddata /app/.tessdata/
ADD --chmod=644 --checksum=sha256:8280aed0782fe27257a68ea10fe7ef324ca0f8d85bd2fd145d1c2b560bcb66ba https://raw.githubusercontent.com/tesseract-ocr/tessdata_best/main/eng.traineddata /app/.tessdata/
COPY backend/*.py /app/backend/
COPY backend/agencies.json backend/permissions.json backend/destinations.json /app/backend/
COPY backend/migrations /app/backend/migrations
COPY docs/index.html /app/docs/
COPY docs/img /app/docs/img
COPY --from=ui /app/frontend/dist /app/frontend/dist
USER app
EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=5s CMD python -c "import os,urllib.request as u,urllib.parse as p; u.urlopen(u.Request('http://127.0.0.1:8000/healthz', headers={'Host':p.urlsplit(os.environ['PK_ORIGIN']).netloc}),timeout=3)"
CMD ["python", "-m", "uvicorn", "backend.main:app", "--host", "0.0.0.0", "--port", "8000", "--limit-concurrency", "64", "--no-access-log"]

# The public demo adds its own throwaway PostgreSQL. Production builds stop at the stage above.
FROM app AS demo
USER root
RUN apt-get update && apt-get install -y --no-install-recommends postgresql \
    && rm -rf /var/lib/apt/lists/* /var/lib/postgresql && useradd -m -u 1000 demo
ENV PATH="/usr/lib/postgresql/15/bin:$PATH" PORT=7860
COPY backend/demo.sh /app/backend/
COPY shared/sample.json /app/shared/
USER demo
EXPOSE 7860
CMD ["sh", "backend/demo.sh"]
