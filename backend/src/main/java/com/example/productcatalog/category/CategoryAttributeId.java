package com.example.productcatalog.category;

import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;
import java.io.Serializable;
import java.util.Objects;

@Embeddable
public class CategoryAttributeId implements Serializable {
    private static final long serialVersionUID = 1L;

    @Column(name = "category_id", nullable = false)
    private Long categoryId;

    @Column(name = "attribute_code", nullable = false, length = 100)
    private String attributeCode;

    protected CategoryAttributeId() {}

    public CategoryAttributeId(Long categoryId, String attributeCode) {
        this.categoryId = categoryId;
        this.attributeCode = attributeCode;
    }

    public Long getCategoryId() {
        return categoryId;
    }
    public String getAttributeCode() {
        return attributeCode;
    }

    @Override
    public boolean equals(Object other) {
        if (this == other) return true;
        if (!(other instanceof CategoryAttributeId that)) return false;
        return Objects.equals(categoryId, that.categoryId) && Objects.equals(attributeCode, that.attributeCode);
    }

    @Override
    public int hashCode() {
        return Objects.hash(categoryId, attributeCode);
    }
}

