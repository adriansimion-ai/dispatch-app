#!/bin/bash

# Install dependencies
npm install

# Run migrations
npm run db:init

# Start server
npm start
