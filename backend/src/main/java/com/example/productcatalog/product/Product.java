package com.example.productcatalog.product;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import com.example.productcatalog.category.Category;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Objects;

@Entity
@Table(name = "product")
public class Product {
    @Id
    @Column(nullable = false, length = 13, updatable = false)
    private String ean;
    @Column(nullable = false, length = 255)
    private String name;
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "category_id", nullable = false)
    private Category category;
    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private ProductStatus status;
    @Column(name = "updated_at", nullable = false, columnDefinition = "timestamptz")
    private Instant updatedAt;
    @Version
    @Column(nullable = false)
    private Long version;

    protected Product() {}
    public Product(String ean, String name, Category category) {
        this.ean = ean;
        this.name = name;
        this.category = category;
        this.status = ProductStatus.DRAFT;
        this.updatedAt = Instant.now().truncatedTo(ChronoUnit.MICROS);
    }

    public void rename(String name) {
        this.name = name;
        markUpdated(Instant.now());
    }

    public void revise(String name, Category category, ProductStatus status) {
        this.name = name;
        this.category = category;
        this.status = status;
        markUpdated(Instant.now());
    }

    /**
     * Services must call this for attribute-only changes in the same transaction.
     * PostgreSQL stores microseconds; advance at least one microsecond to ensure a dirty parent.
     */
    public void markUpdated(Instant modificationTime) {
        Instant candidate = Objects.requireNonNull(modificationTime).truncatedTo(ChronoUnit.MICROS);
        updatedAt = candidate.isAfter(updatedAt) ? candidate : updatedAt.plus(1, ChronoUnit.MICROS);
    }
    public String getEan() {
        return ean;
    }
    public String getName() {
        return name;
    }
    public Category getCategory() {
        return category;
    }
    public ProductStatus getStatus() {
        return status;
    }
    public Instant getUpdatedAt() {
        return updatedAt;
    }
    public Long getVersion() {
        return version;
    }

}

