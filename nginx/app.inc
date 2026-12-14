# Proxy settings + locations of the app, included inside a server block.
client_max_body_size 200m;

proxy_http_version 1.1;
proxy_set_header Host $http_host; # keep the port: Server Actions compare it with Origin (CSRF check)
proxy_set_header X-Forwarded-Host $http_host;
proxy_set_header X-Real-IP $remote_addr;
proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
proxy_set_header X-Forwarded-Proto $scheme;

location = /api/uploads {
    limit_req zone=uploads burst=30 nodelay;
    limit_req_status 429;
    proxy_request_buffering off;
    proxy_pass http://picdrop_app;
}

# Stream zip/downloads straight through instead of buffering to disk.
location ~ ^/api/images/(zip|[^/]+/download)$ {
    proxy_buffering off;
    proxy_pass http://picdrop_app;
}

location = /login {
    limit_req zone=login burst=10 nodelay;
    limit_req_status 429;
    proxy_pass http://picdrop_app;
}

location / {
    proxy_pass http://picdrop_app;
}
