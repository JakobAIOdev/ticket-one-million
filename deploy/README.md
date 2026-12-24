# Hosting the game

`deploy.sh` builds the game on your computer and starts two small containers on a server with Docker: `ticket_web` (static files on port 8080) and `ticket_relay` (co-op, reachable only through the web container at `/relay`).

```sh
PROXY_NETWORK=my_proxy_net deploy/deploy.sh user@host
```

Then point your reverse proxy, which provides https, at the web container. With Caddy:

```
play.example.com {
	reverse_proxy ticket_web:8080
}
```

On an https page the game suggests `wss://<its own host>/relay` for co-op, so players only need a room code.
