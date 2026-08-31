# Multi-stage Dockerfile for Next.js 16 App with Python pdf2docx Engine

FROM node:20-bookworm-slim AS base

# Install Python 3, pip, and required OpenCV/C++ runtime system libraries
RUN apt-get update && apt-get install -y --no-install-recommends \
    python3 \
    python3-pip \
    python3-venv \
    libgl1 \
    libglib2.0-0 \
    && rm -rf /var/lib/apt/lists/*

# Setup virtualenv for python dependencies
ENV VIRTUAL_ENV=/opt/venv
RUN python3 -m venv $VIRTUAL_ENV
ENV PATH="$VIRTUAL_ENV/bin:$PATH"

# Install python conversion dependencies
RUN pip install --no-cache-dir pdf2docx

WORKDIR /app

# Install Node dependencies
COPY package*.json ./
RUN npm ci

# Copy source code
COPY . .

# Build Next.js application
ENV NEXT_TELEMETRY_DISABLED=1
ENV NODE_ENV=production
RUN npm run build

EXPOSE 3000

# Start production server
CMD ["npm", "run", "start"]
