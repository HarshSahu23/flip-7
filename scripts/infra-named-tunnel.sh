cd '/mnt/d/Harsh Data/Coding/Personal Projects/flip-7'
docker compose -f docker-compose.yml -f compose.tunnel.yml up -d --build --wait
docker compose -f docker-compose.yml -f compose.tunnel.yml ps
curl -si -H 'Origin: https://445859418.xyz' https://api.445859418.xyz/api/health
docker compose -f docker-compose.yml -f compose.tunnel.yml down