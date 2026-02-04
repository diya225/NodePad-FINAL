#!/bin/bash

# Colors for output
GREEN='\033[0;32m'
BLUE='\033[0;34m'
RED='\033[0;31m'
NC='\033[0m' # No Color

echo -e "${GREEN}=========================================="
echo "   NodePad Spell Checker Server"
echo -e "==========================================${NC}"
echo ""

# Check if Python is installed
if command -v python3 &> /dev/null; then
    echo -e "${BLUE}Starting server with Python 3...${NC}"
    echo ""
    python3 server.py
elif command -v python &> /dev/null; then
    echo -e "${BLUE}Starting server with Python...${NC}"
    echo ""
    python server.py
else
    echo -e "${RED}ERROR: Python is not installed${NC}"
    echo ""
    echo "Please install Python 3 from:"
    echo "  - Mac: brew install python3"
    echo "  - Linux: sudo apt install python3"
    echo ""
    exit 1
fi
