REM stop server
wsl -e bash -c "cd \"$(wslpath '%CD%')\" && docker compose down"

REM start server
wsl -e bash -c "cd \"$(wslpath '%CD%')\" && docker compose up -d"
