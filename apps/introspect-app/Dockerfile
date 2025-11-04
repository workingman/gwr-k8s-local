FROM node:20-alpine

# Install network utilities for introspection
RUN apk add --no-cache \
    iproute2 \
    net-tools \
    curl

# Create app directory
WORKDIR /app

# Copy package files
COPY app/package*.json ./

# Install dependencies
RUN npm install --production

# Copy application code
COPY app/server.js ./

# Expose port
EXPOSE 3000

# Run as non-root user for security
USER node

# Start the application
CMD ["node", "server.js"]
