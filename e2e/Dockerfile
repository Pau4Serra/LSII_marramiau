FROM node:22-alpine AS frontend
WORKDIR /app/frontend
COPY frontend/package*.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build:prod

FROM alpine:3.21 AS fixtures
RUN apk add --no-cache ffmpeg
WORKDIR /catalog
COPY e2e/fixtures/ ./
RUN ffmpeg -f lavfi -i color=c=blue:s=160x90:r=10 -t 3 -c:v libx264 -pix_fmt yuv420p -movflags +faststart 1.mp4 \
    && ffmpeg -i 1.mp4 -frames:v 1 1.webp \
    && ffmpeg -f lavfi -i color=c=red:s=160x90:r=10 -t 3 -c:v libx264 -pix_fmt yuv420p -movflags +faststart 2.mp4 \
    && ffmpeg -i 2.mp4 -frames:v 1 2.webp

FROM maven:3.9-amazoncorretto-21 AS backend
WORKDIR /app/backend
COPY backend/pom.xml ./
COPY backend/src/ src/
COPY --from=frontend /app/frontend/dist/ src/main/resources/static/
RUN mvn -B -DskipTests package org.springframework.boot:spring-boot-maven-plugin:3.3.3:repackage

FROM amazoncorretto:21-alpine
WORKDIR /app
COPY --from=backend /app/backend/target/protube-back-*.jar app.jar
COPY --from=fixtures /catalog/ /catalog/
ENTRYPOINT ["java", "-jar", "app.jar"]
