# Include inside the Taxi CUSTOMER server only. Rutas and Taxi must share the
# explicitly configured Docker network; do not expose the upstream port publicly.
location = /assets/ruta-habana-pilot.json {
    add_header Cache-Control "no-store" always;
    try_files $uri =404;
}

location ~ ^/ruta-habana-api/(?<ruta_action>suggest|place|reverse|route)$ {
    if ($request_method != GET) { return 405; }
    access_log off;
    error_log /dev/null crit;
    resolver 127.0.0.11 valid=10s ipv6=off;
    set $ruta_host rutas-cuba-web-1:3108;
    set $ruta_api /api/v1/search/$ruta_action;
    if ($ruta_action = route) { set $ruta_api /api/route; }
    proxy_pass http://$ruta_host$ruta_api$is_args$args;
    proxy_http_version 1.1;
    proxy_pass_request_headers off;
    proxy_pass_request_body off;
    proxy_set_header Host rutas-cuba-web-1;
    proxy_set_header Connection "";
    proxy_set_header Content-Length "";
    proxy_hide_header Set-Cookie;
    proxy_hide_header Cache-Control;
    add_header Cache-Control "no-store" always;
    proxy_connect_timeout 2s;
    proxy_read_timeout 13s;
}

location /ruta-habana-api/ { return 404; }
