# Pure Django — no React frontend build stage needed
FROM nginx:alpine
COPY deploy/hataro-web/nginx/default.conf /etc/nginx/conf.d/default.conf
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
