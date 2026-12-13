package com.example.productcatalog.category;

import jakarta.persistence.Column;
import jakarta.persistence.EmbeddedId;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.MapsId;
import jakarta.persistence.Table;
import com.example.productcatalog.attribute.Attribute;

@Entity
@Table(name = "category_attribute")
public class CategoryAttribute {
    @EmbeddedId
    private CategoryAttributeId id;
    @MapsId("categoryId")
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "category_id", nullable = false)
    private Category category;
    @MapsId("attributeCode")
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "attribute_code", nullable = false)
    private Attribute attribute;
    @Column(nullable = false)
    private boolean required;

    protected CategoryAttribute() {}
    public CategoryAttribute(Category category, Attribute attribute, boolean required) {
        this.id = new CategoryAttributeId(category.getId(), attribute.getCode());
        this.category = category;
        this.attribute = attribute;
        this.required = required;
    }
    public CategoryAttributeId getId() {
        return id;
    }
    public Category getCategory() {
        return category;
    }
    public Attribute getAttribute() {
        return attribute;
    }
    public boolean isRequired() {
        return required;
    }

}

