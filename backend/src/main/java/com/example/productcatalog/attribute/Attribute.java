package com.example.productcatalog.attribute;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import com.example.productcatalog.dictionary.Dictionary;

@Entity
@Table(name = "attribute")
public class Attribute {
    @Id
    @Column(nullable = false, length = 100, updatable = false)
    private String code;
    @Column(nullable = false, length = 255)
    private String name;
    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private AttributeType type;
    @Column(name = "multi_valued", nullable = false)
    private boolean multiValued;
    @ManyToOne(fetch = FetchType.LAZY, optional = true)
    @JoinColumn(name = "dictionary_id", nullable = true)
    private Dictionary dictionary;

    protected Attribute() {}
    public Attribute(String code, String name, AttributeType type, boolean multiValued, Dictionary dictionary) {
        this.code = code;
        this.name = name;
        this.type = type;
        this.multiValued = multiValued;
        this.dictionary = dictionary;
    }
    public String getCode() {
        return code;
    }
    public String getName() {
        return name;
    }
    public AttributeType getType() {
        return type;
    }
    public boolean isMultiValued() {
        return multiValued;
    }
    public Dictionary getDictionary() {
        return dictionary;
    }

}

