#!/bin/bash

# Colors for better UI
RED='\033[0;31m'
GREEN='\033[0;32m'
BLUE='\033[0;34m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

show_menu() {
    clear
    echo -e "${BLUE}========================================"
    echo "      NodePad - DSA Text Editor"
    echo -e "========================================${NC}"
    echo ""
    echo "1. Build Backend (First time setup)"
    echo "2. Start Backend Server"
    echo "3. Open Frontend (Browser)"
    echo "4. Build and Start (Complete Setup)"
    echo "5. Exit"
    echo ""
    echo "========================================"
    read -p "Select an option (1-5): " choice
    echo ""
}

build_backend() {
    clear
    echo -e "${YELLOW}Building backend...${NC}"
    echo ""
    
    if [ ! -f "build_unix.sh" ]; then
        echo -e "${RED}ERROR: build_unix.sh not found!${NC}"
        read -p "Press Enter to continue..."
        return
    fi
    
    chmod +x build_unix.sh
    ./build_unix.sh
    
    read -p "Press Enter to continue..."
}

start_backend() {
    clear
    echo -e "${GREEN}Starting backend server...${NC}"
    echo ""
    echo "The server will run on http://localhost:8080"
    echo "Press Ctrl+C to stop the server"
    echo ""
    
    if [ ! -f "backend_server" ]; then
        echo -e "${RED}ERROR: Backend not compiled!${NC}"
        echo "Please run option 1 first to build the backend."
        echo ""
        read -p "Press Enter to continue..."
        return
    fi
    
    ./backend_server
    
    read -p "Press Enter to continue..."
}

open_frontend() {
    clear
    echo -e "${GREEN}Opening frontend in browser...${NC}"
    echo ""
    
    if [ ! -f "index.html" ]; then
        echo -e "${RED}ERROR: index.html not found!${NC}"
        echo "Please make sure all files are in the same directory."
        read -p "Press Enter to continue..."
        return
    fi
    
    # Try different browser commands
    if command -v xdg-open &> /dev/null; then
        xdg-open index.html
    elif command -v open &> /dev/null; then
        open index.html
    elif command -v gnome-open &> /dev/null; then
        gnome-open index.html
    else
        echo -e "${YELLOW}Could not detect browser command.${NC}"
        echo "Please open index.html manually in your browser."
    fi
    
    echo "Frontend opened in your default browser!"
    echo "Make sure the backend server is running (option 2)"
    echo ""
    read -p "Press Enter to continue..."
}

build_and_start() {
    clear
    echo -e "${BLUE}Complete setup: Building and starting...${NC}"
    echo ""
    
    # Check if backend exists
    if [ ! -f "backend_server" ]; then
        echo "Step 1: Building backend..."
        chmod +x build_unix.sh
        ./build_unix.sh
        echo ""
    fi
    
    # Start backend in background
    echo "Step 2: Starting backend server..."
    if [ ! -f "backend_server" ]; then
        echo -e "${RED}Build failed. Cannot start server.${NC}"
        read -p "Press Enter to continue..."
        return
    fi
    
    # Start backend in new terminal if possible
    if command -v gnome-terminal &> /dev/null; then
        gnome-terminal -- bash -c "./backend_server; read -p 'Press Enter to close...'"
    elif command -v xterm &> /dev/null; then
        xterm -e "./backend_server" &
    elif command -v osascript &> /dev/null; then
        # macOS
        osascript -e 'tell app "Terminal" to do script "./backend_server"'
    else
        # Fallback: background process
        ./backend_server &
        BACKEND_PID=$!
        echo "Backend started with PID: $BACKEND_PID"
    fi
    
    # Wait for server to start
    echo "Waiting for server to start..."
    sleep 2
    
    # Open frontend
    echo "Step 3: Opening frontend..."
    
    if command -v xdg-open &> /dev/null; then
        xdg-open index.html
    elif command -v open &> /dev/null; then
        open index.html
    else
        echo "Please open index.html manually in your browser."
    fi
    
    echo ""
    echo -e "${GREEN}========================================"
    echo "Setup complete!"
    echo -e "========================================${NC}"
    echo ""
    echo "- Backend server is running"
    echo "- Frontend is open in your browser"
    echo "- Check the other terminal window for backend logs"
    echo ""
    read -p "Press Enter to continue..."
}

# Main loop
while true; do
    show_menu
    
    case $choice in
        1)
            build_backend
            ;;
        2)
            start_backend
            ;;
        3)
            open_frontend
            ;;
        4)
            build_and_start
            ;;
        5)
            clear
            echo -e "${GREEN}Thanks for using NodePad!${NC}"
            echo ""
            exit 0
            ;;
        *)
            echo -e "${RED}Invalid option. Please try again.${NC}"
            sleep 1
            ;;
    esac
done
