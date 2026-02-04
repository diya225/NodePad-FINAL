#!/bin/bash

echo "================================"
echo "NodePad Backend Compiler (Unix)"
echo "================================"
echo ""

# Check if gcc is available
if ! command -v gcc &> /dev/null; then
    echo "ERROR: GCC not found!"
    echo "Please install GCC:"
    echo "  Ubuntu/Debian: sudo apt-get install build-essential"
    echo "  Fedora/RHEL: sudo dnf install gcc"
    echo "  macOS: xcode-select --install"
    echo ""
    exit 1
fi

echo "Compiling backend server..."
gcc backend_server.c -o backend_server

if [ $? -eq 0 ]; then
    echo ""
    echo "================================"
    echo "Compilation successful!"
    echo "================================"
    echo ""
    chmod +x backend_server
    echo "To run the backend server:"
    echo "  ./backend_server"
    echo ""
    echo "The server will start on http://localhost:8080"
    echo ""
else
    echo ""
    echo "================================"
    echo "Compilation FAILED!"
    echo "================================"
    echo "Please check the error messages above."
    echo ""
    exit 1
fi
