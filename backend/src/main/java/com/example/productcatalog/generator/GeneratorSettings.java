package com.example.productcatalog.generator;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;
import java.time.Instant;

@ConfigurationProperties("generator")
public record GeneratorSettings(@DefaultValue("SMALL") Dataset dataset,
        Integer products, Integer categories, Integer attributes, Integer dictionaryValues,
        @DefaultValue("42") long seed, @DefaultValue("500") int batchSize,
        @DefaultValue("6") int maxDepth,
        @DefaultValue("2026-01-01T00:00:00Z") Instant referenceTime) {
    public enum Dataset { SMALL, FULL }

    public GeneratorSettings {
        if (dataset == null) dataset = Dataset.SMALL;
        boolean full = dataset == Dataset.FULL;
        if (products == null) products = full ? 200_000 : 2_000;
        if (categories == null) categories = full ? 500 : 60;
        if (attributes == null) attributes = full ? 300 : 90;
        if (dictionaryValues == null) dictionaryValues = full ? 50_000 : 500;
        if (products < 1 || categories < 12 || attributes < 24 || dictionaryValues < 10
                || batchSize < 1 || batchSize > 2000 || maxDepth < 1 || maxDepth > 6 || referenceTime == null)
            throw new IllegalArgumentException("Generator requires products>=1, categories>=12, attributes>=24, dictionary-values>=10, batch-size=1..2000, max-depth=1..6 and reference-time");
    }
}
