package com.example.productcatalog.product;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import com.example.productcatalog.attribute.Attribute;
import com.example.productcatalog.dictionary.DictionaryValue;
import java.math.BigDecimal;
import java.util.Objects;

@Entity
@Table(name = "product_attribute")
public class ProductAttribute {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "product_ean", nullable = false)
    private Product product;
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "attribute_code", nullable = false)
    private Attribute attribute;
    @Column(name = "text_value", columnDefinition = "text")
    private String textValue;
    @Column(name = "number_value", columnDefinition = "numeric")
    private BigDecimal numberValue;
    @Column(name = "boolean_value")
    private Boolean booleanValue;
    @ManyToOne(fetch = FetchType.LAZY, optional = true)
    @JoinColumn(name = "dictionary_value_id", nullable = true)
    private DictionaryValue dictionaryValue;

    protected ProductAttribute() {}
    private ProductAttribute(Product product, Attribute attribute) {
        this.product = product;
        this.attribute = attribute;
    }

    public static ProductAttribute text(Product product, Attribute attribute, String value) {
        ProductAttribute result = new ProductAttribute(product, attribute);
        result.textValue = Objects.requireNonNull(value);
        return result;
    }

    public static ProductAttribute number(Product product, Attribute attribute, BigDecimal value) {
        ProductAttribute result = new ProductAttribute(product, attribute);
        result.numberValue = Objects.requireNonNull(value);
        return result;
    }

    public static ProductAttribute bool(Product product, Attribute attribute, boolean value) {
        ProductAttribute result = new ProductAttribute(product, attribute);
        result.booleanValue = value;
        return result;
    }

    public static ProductAttribute dictionary(Product product, Attribute attribute, DictionaryValue value) {
        ProductAttribute result = new ProductAttribute(product, attribute);
        result.dictionaryValue = Objects.requireNonNull(value);
        return result;
    }
    public Long getId() {
        return id;
    }
    public Product getProduct() {
        return product;
    }
    public Attribute getAttribute() {
        return attribute;
    }
    public String getTextValue() {
        return textValue;
    }
    public BigDecimal getNumberValue() {
        return numberValue;
    }
    public Boolean getBooleanValue() {
        return booleanValue;
    }
    public DictionaryValue getDictionaryValue() {
        return dictionaryValue;
    }

}

