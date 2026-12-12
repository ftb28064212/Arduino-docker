# syntax=docker/dockerfile:1

# ---------------------------------------------------------------- web app build
FROM node:22-bookworm-slim AS web
WORKDIR /src/web
COPY web/package.json web/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY web/ ./
RUN npm run build

# ---------------------------------------------------------------- runtime
FROM node:22-bookworm-slim

ARG ARDUINO_CLI_VERSION=1.6.0
# Libraries pre-installed in the image, comma-separated (more can be added from the UI)
ARG ARDUINO_LIBRARIES="Servo,LiquidCrystal,Stepper,Keypad,MFRC522,Adafruit NeoPixel,IRremote,Adafruit SSD1306,Adafruit GFX Library,Adafruit BusIO"
ARG TARGETARCH

RUN apt-get update \
 && apt-get install -y --no-install-recommends ca-certificates curl \
 && rm -rf /var/lib/apt/lists/*

RUN case "${TARGETARCH:-amd64}" in \
      amd64) ARCH=64bit ;; \
      arm64) ARCH=ARM64 ;; \
      arm)   ARCH=ARMv7 ;; \
      *) echo "Unsupported architecture: ${TARGETARCH}" >&2; exit 1 ;; \
    esac \
 && curl -fsSL "https://github.com/arduino/arduino-cli/releases/download/v${ARDUINO_CLI_VERSION}/arduino-cli_${ARDUINO_CLI_VERSION}_Linux_${ARCH}.tar.gz" \
    | tar -xz -C /usr/local/bin arduino-cli \
 && arduino-cli version

ENV ARDUINO_DIRECTORIES_DATA=/opt/arduino/data \
    ARDUINO_DIRECTORIES_DOWNLOADS=/opt/arduino/staging \
    ARDUINO_DIRECTORIES_USER=/opt/arduino/user \
    ARDUINO_BUILD_CACHE_PATH=/opt/arduino/cache \
    BUNDLED_LIBRARIES=/opt/arduino/bundled/libraries

# Install the AVR core (Uno/Nano toolchain) and libraries, then compile an empty
# sketch once for each board so the Arduino core is already in the build cache.
# The libraries go to /opt/arduino/bundled, not /opt/arduino/user: that folder is
# a volume (docker-compose.yml), and Docker copies an image's files into a volume
# only when the volume is created, so libraries added to the image later would
# stay hidden. The server copies new ones into the volume when it starts.
RUN arduino-cli core update-index \
 && arduino-cli core install arduino:avr \
 && arduino-cli lib update-index \
 && IFS=',' && set -f && ARDUINO_DIRECTORIES_USER=/opt/arduino/bundled arduino-cli lib install ${ARDUINO_LIBRARIES} && unset IFS && set +f \
 && mkdir -p /tmp/warmup/warmup \
 && printf 'void setup() {}\nvoid loop() {}\n' > /tmp/warmup/warmup/warmup.ino \
 && arduino-cli compile --fqbn arduino:avr:uno /tmp/warmup/warmup \
 && arduino-cli compile --fqbn arduino:avr:nano /tmp/warmup/warmup \
 && rm -rf /tmp/warmup /opt/arduino/staging \
 && mkdir -p /opt/arduino/staging /opt/arduino/user/libraries /data \
 && chown -R node:node /opt/arduino /data

WORKDIR /app
COPY server/ ./server/
COPY --from=web /src/web/dist ./web/dist

ENV NODE_ENV=production \
    PORT=8080 \
    DATA_DIR=/data \
    STATIC_DIR=/app/web/dist

USER node
EXPOSE 8080
VOLUME ["/data"]
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s \
  CMD node -e "fetch('http://localhost:8080/api/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"
CMD ["node", "server/server.js"]
