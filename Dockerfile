# Stage 1: Build
FROM node:22-alpine AS builder
WORKDIR /app

# Copy package files and npmrc (must be copied before npm ci)
COPY package*.json .npmrc* ./

# Install dependencies — legacy-peer-deps needed for @vite-pwa/astro Astro 6 compat
RUN npm ci --legacy-peer-deps || npm install --legacy-peer-deps

# Copy source
COPY . .

# Build the Astro app
RUN npm run build

# Stage 2: Production
FROM node:22-alpine AS runner
WORKDIR /app

# Copy built output and dependencies
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/package*.json ./
COPY --from=builder /app/node_modules ./node_modules

# Expose port
EXPOSE 4321

# Set environment
ENV HOST=0.0.0.0
ENV PORT=4321

# Start the server
CMD ["node", "dist/server/entry.mjs"]
