FROM eclipse-temurin:21-jdk-alpine AS build
WORKDIR /workspace
COPY .mvn/ .mvn/
COPY mvnw pom.xml ./
COPY src/ src/
# Testcontainers tests run separately against Docker, outside the image build.
RUN --mount=type=cache,target=/root/.m2 \
    sh ./mvnw -B -ntp -Dmaven.test.skip=true package

FROM eclipse-temurin:21-jre-alpine AS runtime
RUN addgroup -S catalog && adduser -S -G catalog catalog
WORKDIR /app
COPY --from=build --chown=catalog:catalog /workspace/target/product-catalog-*.jar app.jar
USER catalog
EXPOSE 8080
ENTRYPOINT ["java", "-jar", "/app/app.jar"]
